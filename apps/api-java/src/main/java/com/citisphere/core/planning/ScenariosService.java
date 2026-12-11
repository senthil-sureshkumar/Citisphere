package com.citisphere.core.planning;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.workforce.WorkforceHistoryService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Deterministic, versioned workforce what-if comparisons. */
@Service
public class ScenariosService {


    private final Db db;
    private final AuditWriter audit;
    private final WorkforceHistoryService history;
    private final ObjectMapper mapper;

    public ScenariosService(Db db, AuditWriter audit, WorkforceHistoryService history, ObjectMapper mapper) {
        this.db = db;
        this.audit = audit;
        this.history = history;
        this.mapper = mapper;
    }

    private record Assumptions(int addEmployees, int removeEmployees, Integer departmentHeadcountTarget, int hiringTargetAdjustment) {
    }

    private static Access.Scope access(AuthContext auth) {
        Access.requireRole(auth, RoleCode.HR, RoleCode.EXECUTIVE);
        return Access.resolve(auth, EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
    }

    private static String scopeSql(Access.Scope a, String alias) {
        return alias + ".\"organizationId\" = :org" + (a.kind() == Access.Kind.DEPARTMENT ? " AND " + alias + ".\"departmentId\" = :dept" : "");
    }

    private static LocalDate parseDate(String v) {
        try {
            return LocalDate.parse(v.substring(0, Math.min(10, v.length())));
        } catch (RuntimeException e) {
            throw ApiException.badRequest("Scenario baseline range is invalid");
        }
    }

    private static LocalDate day(Object instant) {
        return ((Instant) instant).atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static Assumptions normalize(Map<String, Integer> given, boolean anyPresent) {
        if (!anyPresent) throw ApiException.badRequest("At least one supported scenario assumption is required");
        Assumptions a = new Assumptions(given.getOrDefault("addEmployees", 0), given.getOrDefault("removeEmployees", 0),
                given.get("departmentHeadcountTarget"), given.getOrDefault("hiringTargetAdjustment", 0));
        if (a.addEmployees() == 0 && a.removeEmployees() == 0 && a.departmentHeadcountTarget() == null && a.hiringTargetAdjustment() == 0) {
            throw ApiException.badRequest("At least one scenario assumption must change the recorded baseline or target");
        }
        return a;
    }

    private static Map<String, Integer> readAssumptions(JsonNode node) {
        if (node == null || !node.isObject()) throw ApiException.badRequest("assumptions must be an object");
        Map<String, Integer> out = new LinkedHashMap<>();
        int[][] bounds = {{0, 100_000}, {0, 100_000}, {0, 100_000}, {-100_000, 100_000}};
        String[] keys = {"addEmployees", "removeEmployees", "departmentHeadcountTarget", "hiringTargetAdjustment"};
        for (int i = 0; i < keys.length; i++) {
            JsonNode v = node.get(keys[i]);
            if (v == null || v.isNull()) continue;
            if (!v.isInt()) throw ApiException.badRequest(keys[i] + " must be an integer number");
            if (v.asInt() < bounds[i][0] || v.asInt() > bounds[i][1]) throw ApiException.badRequest(keys[i] + " is out of range");
            out.put(keys[i], v.asInt());
        }
        return out;
    }

    private static String requestedStatus(String status) {
        if ("SUPERSEDED".equals(status)) throw ApiException.badRequest("SUPERSEDED status is managed by scenario versioning");
        return status == null ? "DRAFT" : status;
    }

    private Map<String, Object> department(Access.Scope access, String requested) {
        String id = access.kind() == Access.Kind.DEPARTMENT ? access.departmentId() : (requested == null || requested.isEmpty() ? null : requested);
        if (access.kind() == Access.Kind.DEPARTMENT && requested != null && !requested.isEmpty() && !requested.equals(access.departmentId())) throw ApiException.notFound("Department not found");
        if (id == null) return null;
        return db.one("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", access.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Department not found"));
    }

    private record Calculated(Map<String, Object> baseline, Map<String, Object> result, LocalDate from, LocalDate to) {
    }

    @SuppressWarnings("unchecked")
    private Calculated calculate(AuthContext auth, Access.Scope access, Map<String, Object> department, String baselineFrom, String baselineTo, Assumptions a) {
        LocalDate from = parseDate(baselineFrom);
        LocalDate to = parseDate(baselineTo);
        if (from.isAfter(to)) throw ApiException.badRequest("Scenario baseline range is invalid");
        if (to.isAfter(LocalDate.now(ZoneOffset.UTC))) throw ApiException.badRequest("Scenario baseline cannot use a future date");
        if (ChronoUnit.DAYS.between(from, to) + 1 > 366) throw ApiException.badRequest("Scenario baseline supports a maximum range of 366 days");
        if (a.departmentHeadcountTarget() != null && department == null) throw ApiException.badRequest("A department headcount target requires a department-scoped scenario");
        Map<String, Object> hc = department != null ? history.headcountForDepartment(auth, (String) department.get("id"), from.toString(), to.toString()) : history.headcount(auth, from.toString(), to.toString());
        Map<String, Object> range = (Map<String, Object>) hc.get("range");
        if (!Boolean.TRUE.equals(range.get("complete"))) {
            throw ApiException.badRequest("Scenario baseline is not covered by workforce history; reliable history begins " + range.get("coverageFrom"));
        }
        List<Map<String, Object>> points = (List<Map<String, Object>>) hc.get("points");
        Map<String, Object> last = points.isEmpty() ? null : points.get(points.size() - 1);
        if (last == null || !to.toString().equals(last.get("date"))) throw ApiException.badRequest("No reliable workforce baseline exists for the selected date");

        String org = access.organizationId();
        String deptId = department == null ? null : (String) department.get("id");
        var p = Db.params("org", org, "dept", deptId);
        List<Map<String, Object>> openings = db.rows("""
                SELECT j."id", (SELECT count(*) FROM "JobApplication" a WHERE a."jobOpeningId" = j."id" AND a."stage" NOT IN ('HIRED','REJECTED')) AS "live"
                FROM "JobOpening" j WHERE j."organizationId" = :org AND j."status" = 'OPEN'""" + (deptId != null ? " AND j.\"departmentId\" = :dept" : ""), p);
        List<Object> insightIds = new ArrayList<>();
        for (var r : db.rows("SELECT \"id\" FROM \"WorkforceInsight\" WHERE \"organizationId\" = :org AND \"type\" = 'HIRING_GAP' AND \"status\" = 'OPEN' AND \"departmentId\" "
                + (deptId != null ? "= :dept" : "IS NULL"), p)) insightIds.add(r.get("id"));

        int baselineHeadcount = ((Number) last.get("headcount")).intValue();
        int scenarioHeadcount = baselineHeadcount + a.addEmployees() - a.removeEmployees();
        if (scenarioHeadcount < 0) throw ApiException.badRequest("Remove-employees assumption exceeds the available scenario headcount");
        int baselineHiringTarget = openings.size();
        int scenarioHiringTarget = baselineHiringTarget + a.hiringTargetAdjustment();
        if (scenarioHiringTarget < 0) throw ApiException.badRequest("Hiring target adjustment would make the hiring target negative");
        int covered = (int) openings.stream().filter(o -> ((Number) o.get("live")).intValue() > 0).count();
        int baselineHiringGap = Math.max(0, baselineHiringTarget - covered);
        int scenarioHiringGap = Math.max(0, scenarioHiringTarget - covered);
        int workforceTarget = a.departmentHeadcountTarget() != null ? a.departmentHeadcountTarget() : baselineHeadcount + scenarioHiringTarget;
        int baselineGap = workforceTarget - baselineHeadcount;
        int gap = workforceTarget - scenarioHeadcount;
        int change = scenarioHeadcount - baselineHeadcount;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("baselineHeadcount", baselineHeadcount);
        result.put("scenarioHeadcount", scenarioHeadcount);
        result.put("headcountChange", change);
        result.put("workforceTarget", workforceTarget);
        result.put("baselineWorkforceGap", baselineGap);
        result.put("workforceGap", gap);
        result.put("baselineHiringTarget", baselineHiringTarget);
        result.put("scenarioHiringTarget", scenarioHiringTarget);
        result.put("relatedHiringGap", Db.row("baseline", baselineHiringGap, "scenario", scenarioHiringGap, "change", scenarioHiringGap - baselineHiringGap,
                "coveredOpenings", covered, "relatedInsightIds", insightIds));
        if (department != null) {
            result.put("departmentImpact", Db.row("allocation", "SCOPED", "departmentId", department.get("id"), "departmentName", department.get("name"),
                    "baselineHeadcount", baselineHeadcount, "scenarioHeadcount", scenarioHeadcount, "change", change, "target", workforceTarget, "gap", gap));
        } else {
            result.put("departmentImpact", Db.row("allocation", "UNALLOCATED", "departmentId", null, "departmentName", null, "change", change,
                    "explanation", "Organization-level additions and removals are not allocated to departments because no allocation assumption was supplied."));
        }
        result.put("explanation", List.of(
                "Scenario headcount is " + baselineHeadcount + " baseline employees + " + a.addEmployees() + " additions - " + a.removeEmployees() + " removals = " + scenarioHeadcount + ".",
                a.departmentHeadcountTarget() != null
                        ? "Workforce gap is department target " + a.departmentHeadcountTarget() + " - scenario headcount " + scenarioHeadcount + " = " + gap + "."
                        : "Workforce gap is baseline headcount " + baselineHeadcount + " + scenario hiring target " + scenarioHiringTarget + " - scenario headcount " + scenarioHeadcount + " = " + gap + ".",
                "Hiring gap is scenario hiring target " + scenarioHiringTarget + " - " + covered + " currently candidate-covered openings, floored at zero = " + scenarioHiringGap + "."));
        result.put("decisionNotice", "This deterministic comparison supports human planning. It does not forecast outcomes or make employment decisions.");

        Map<String, Object> baseline = new LinkedHashMap<>();
        baseline.put("from", from.toString());
        baseline.put("to", to.toString());
        baseline.put("headcount", baselineHeadcount);
        baseline.put("historyComplete", true);
        baseline.put("historyCoverageFrom", range.get("coverageFrom"));
        baseline.put("openHiringTarget", baselineHiringTarget);
        baseline.put("coveredOpenings", covered);
        baseline.put("hiringGap", baselineHiringGap);
        baseline.put("department", department == null ? null : Db.row("id", department.get("id"), "name", department.get("name")));
        baseline.put("relatedInsightIds", insightIds);
        return new Calculated(baseline, result, from, to);
    }

    private Map<String, Object> withRelations(String id) {
        var r = db.one("""
                SELECT s.*, d."name" AS "x_dname", u."email" AS "x_email" FROM "WorkforceScenario" s LEFT JOIN "Department" d ON d."id" = s."departmentId"
                LEFT JOIN "User" u ON u."id" = s."createdByUserId" WHERE s."id" = :id
                """, Db.params("id", id)).orElseThrow();
        return shape(r);
    }

    private static Map<String, Object> shape(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) m.put(e.getKey(), e.getValue());
        m.put("department", r.get("departmentId") == null ? null : Db.row("id", r.get("departmentId"), "name", r.get("x_dname")));
        m.put("createdBy", r.get("x_email") == null ? null : Db.row("id", r.get("createdByUserId"), "email", r.get("x_email")));
        return m;
    }

    private static int num(JsonNode n, String key, int fallback) {
        return n == null || !n.hasNonNull(key) ? fallback : n.get(key).asInt();
    }
    public Map<String, Object> options(AuthContext auth) {
        Access.Scope a = access(auth);
        var depts = db.rows("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"organizationId\" = :org" + (a.kind() == Access.Kind.DEPARTMENT ? " AND \"id\" = :dept" : "") + " ORDER BY \"name\" ASC",
                Db.params("org", a.organizationId(), "dept", a.departmentId()));
        return Db.row("scope", a.kind().name(), "departments", depts,
                "supportedAssumptions", List.of("ADD_EMPLOYEES", "REMOVE_EMPLOYEES", "DEPARTMENT_HEADCOUNT_TARGET", "HIRING_TARGET_ADJUSTMENT"));
    }

    public List<Map<String, Object>> list(AuthContext auth) {
        Access.Scope a = access(auth);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT s.*, d."name" AS "x_dname", u."email" AS "x_email" FROM "WorkforceScenario" s LEFT JOIN "Department" d ON d."id" = s."departmentId"
                LEFT JOIN "User" u ON u."id" = s."createdByUserId" WHERE""" + " " + scopeSql(a, "s") + " AND s.\"isLatest\" = true ORDER BY s.\"updatedAt\" DESC",
                Db.params("org", a.organizationId(), "dept", a.departmentId()))) out.add(shape(r));
        return out;
    }

    public Map<String, Object> view(AuthContext auth, String id) {
        Access.Scope a = access(auth);
        var r = db.one("""
                SELECT s.*, d."name" AS "x_dname", u."email" AS "x_email" FROM "WorkforceScenario" s LEFT JOIN "Department" d ON d."id" = s."departmentId"
                LEFT JOIN "User" u ON u."id" = s."createdByUserId" WHERE s."id" = :id AND""" + " " + scopeSql(a, "s"),
                Db.params("id", id, "org", a.organizationId(), "dept", a.departmentId())).orElseThrow(() -> ApiException.notFound("Scenario not found"));
        Map<String, Object> out = shape(r);
        out.put("versions", db.rows("SELECT \"id\",\"version\",\"status\",\"createdAt\",\"createdByUserId\",\"isLatest\" FROM \"WorkforceScenario\" WHERE \"organizationId\" = :org AND \"groupId\" = :g ORDER BY \"version\" DESC",
                Db.params("org", a.organizationId(), "g", r.get("groupId"))));
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        Access.Scope a = access(auth);
        Body in = Body.of(json);
        String name = in.req("name", 120).trim();
        String description = in.opt("description", 1000);
        String departmentId = in.str("departmentId");
        String from = in.req("baselineFrom", 40);
        String to = in.req("baselineTo", 40);
        Map<String, Integer> given = readAssumptions(in.raw("assumptions"));
        String status = in.has("status") && !in.isNull("status") ? in.oneOf("status", true, "DRAFT", "READY", "ARCHIVED", "SUPERSEDED") : null;
        var department = department(a, departmentId);
        Assumptions assumptions = normalize(given, !given.isEmpty());
        Calculated c = calculate(auth, a, department, from, to, assumptions);
        String groupId = UUID.randomUUID().toString();
        String st = requestedStatus(status);
        String id = db.insert("WorkforceScenario", Db.row("organizationId", a.organizationId(), "departmentId", department == null ? null : department.get("id"), "groupId", groupId,
                "name", name, "description", description == null || description.isBlank() ? null : description.trim(), "baselineFrom", c.from(), "baselineTo", c.to(),
                "assumptions", mapper.valueToTree(assumptions), "baselineSnapshot", mapper.valueToTree(c.baseline()), "result", mapper.valueToTree(c.result()), "version", 1,
                "status", st, "isLatest", true, "createdByUserId", auth.userId(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("groupId", groupId);
        meta.put("version", 1);
        meta.put("departmentId", department == null ? null : department.get("id"));
        meta.put("status", st);
        audit.record(a.organizationId(), auth.userId(), "WORKFORCE_SCENARIO_CREATED", "WorkforceScenario", id, meta);
        Map<String, Object> out = new LinkedHashMap<>(db.one("SELECT * FROM \"WorkforceScenario\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
        out.put("department", department);
        return out;
    }

    @Transactional
    public Map<String, Object> update(AuthContext auth, String id, JsonNode json) {
        Access.Scope a = access(auth);
        Body in = Body.of(json);
        var current = db.one("""
                SELECT s.*, d."name" AS "x_dname" FROM "WorkforceScenario" s LEFT JOIN "Department" d ON d."id" = s."departmentId" WHERE s."id" = :id AND""" + " " + scopeSql(a, "s"),
                Db.params("id", id, "org", a.organizationId(), "dept", a.departmentId())).orElseThrow(() -> ApiException.notFound("Scenario not found"));
        if (!Boolean.TRUE.equals(current.get("isLatest"))) throw ApiException.conflict("Only the latest scenario version can be updated");
        Map<String, Integer> merged = new LinkedHashMap<>();
        JsonNode prev = (JsonNode) current.get("assumptions");
        for (String k : List.of("addEmployees", "removeEmployees", "departmentHeadcountTarget", "hiringTargetAdjustment")) {
            if (prev.hasNonNull(k)) merged.put(k, prev.get(k).asInt());
        }
        if (in.has("assumptions") && !in.isNull("assumptions")) merged.putAll(readAssumptions(in.raw("assumptions")));
        Assumptions assumptions = normalize(merged, !merged.isEmpty());
        String from = in.has("baselineFrom") ? in.req("baselineFrom", 40) : day(current.get("baselineFrom")).toString();
        String to = in.has("baselineTo") ? in.req("baselineTo", 40) : day(current.get("baselineTo")).toString();
        Map<String, Object> dept = current.get("departmentId") == null ? null : Db.row("id", current.get("departmentId"), "name", current.get("x_dname"));
        Calculated c = calculate(auth, a, dept, from, to, assumptions);
        String currentStatus = String.valueOf(current.get("status"));
        String requested = in.has("status") && !in.isNull("status") ? in.oneOf("status", true, "DRAFT", "READY", "ARCHIVED", "SUPERSEDED") : null;
        String status = requestedStatus(requested != null ? requested : (currentStatus.equals("SUPERSEDED") ? null : currentStatus));
        int replaced = db.update("UPDATE \"WorkforceScenario\" SET \"isLatest\" = false, \"status\" = 'SUPERSEDED', \"updatedAt\" = now() WHERE \"id\" = :id AND \"organizationId\" = :org AND \"isLatest\" = true",
                Db.params("id", id, "org", a.organizationId()));
        if (replaced != 1) throw ApiException.conflict("Scenario was updated by another request");
        String newName = in.has("name") ? in.req("name", 120).trim() : (String) current.get("name");
        String desc = in.has("description") ? in.opt("description", 1000) : (String) current.get("description");
        int version = ((Number) current.get("version")).intValue() + 1;
        String newId = db.insert("WorkforceScenario", Db.row("organizationId", a.organizationId(), "departmentId", current.get("departmentId"), "groupId", current.get("groupId"),
                "name", newName, "description", desc == null || desc.isBlank() ? null : desc.trim(), "baselineFrom", c.from(), "baselineTo", c.to(),
                "assumptions", mapper.valueToTree(assumptions), "baselineSnapshot", mapper.valueToTree(c.baseline()), "result", mapper.valueToTree(c.result()),
                "version", version, "status", status, "isLatest", true, "createdByUserId", auth.userId(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("groupId", current.get("groupId"));
        meta.put("previousScenarioId", id);
        meta.put("previousVersion", current.get("version"));
        meta.put("version", version);
        meta.put("departmentId", current.get("departmentId"));
        meta.put("status", status);
        audit.record(a.organizationId(), auth.userId(), "WORKFORCE_SCENARIO_VERSION_CREATED", "WorkforceScenario", newId, meta);
        Map<String, Object> out = new LinkedHashMap<>(db.one("SELECT * FROM \"WorkforceScenario\" WHERE \"id\" = :id", Db.params("id", newId)).orElseThrow());
        out.put("department", dept);
        return out;
    }

    public Map<String, Object> compare(AuthContext auth, String id, String againstId) {
        Access.Scope a = access(auth);
        var scenario = db.one("SELECT * FROM \"WorkforceScenario\" WHERE \"id\" = :id AND " + scopeSql(a, "\"WorkforceScenario\"").replace("\"WorkforceScenario\".", ""),
                Db.params("id", id, "org", a.organizationId(), "dept", a.departmentId())).orElseThrow(() -> ApiException.notFound("Scenario not found"));
        Map<String, Object> against = null;
        if (againstId != null && !againstId.isEmpty()) {
            against = db.one("SELECT * FROM \"WorkforceScenario\" WHERE \"id\" = :id AND " + scopeSql(a, "\"WorkforceScenario\"").replace("\"WorkforceScenario\".", ""),
                    Db.params("id", againstId, "org", a.organizationId(), "dept", a.departmentId())).orElseThrow(() -> ApiException.notFound("Comparison scenario not found"));
        } else if (((Number) scenario.get("version")).intValue() > 1) {
            against = db.one("SELECT * FROM \"WorkforceScenario\" WHERE \"organizationId\" = :org AND \"groupId\" = :g AND \"version\" = :v",
                    Db.params("org", a.organizationId(), "g", scenario.get("groupId"), "v", ((Number) scenario.get("version")).intValue() - 1)).orElse(null);
        }
        JsonNode result = (JsonNode) scenario.get("result");
        JsonNode againstResult = against == null ? null : (JsonNode) against.get("result");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scenario", Db.row("id", scenario.get("id"), "name", scenario.get("name"), "version", scenario.get("version"), "status", scenario.get("status"),
                "baseline", scenario.get("baselineSnapshot"), "result", result));
        out.put("against", against != null
                ? Db.row("id", against.get("id"), "name", against.get("name"), "version", against.get("version"), "status", against.get("status"), "result", againstResult)
                : Db.row("id", null, "name", "Recorded baseline", "version", 0, "status", "BASELINE", "result", null));
        int hcNow = num(result, "scenarioHeadcount", 0);
        out.put("difference", Db.row(
                "headcount", hcNow - (againstResult != null ? num(againstResult, "scenarioHeadcount", 0) : num(result, "baselineHeadcount", 0)),
                "workforceGap", num(result, "workforceGap", 0) - (againstResult != null ? num(againstResult, "workforceGap", 0) : num(result, "baselineWorkforceGap", 0)),
                "hiringTarget", num(result, "scenarioHiringTarget", 0) - (againstResult != null ? num(againstResult, "scenarioHiringTarget", 0) : num(result, "baselineHiringTarget", 0)),
                "hiringGap", num(result.get("relatedHiringGap"), "scenario", 0) - (againstResult != null ? num(againstResult.get("relatedHiringGap"), "scenario", 0) : num(result.get("relatedHiringGap"), "baseline", 0))));
        out.put("methodology", "Comparison uses persisted baseline and scenario snapshots. Positive workforce gap means the recorded target exceeds scenario headcount.");
        out.put("decisionNotice", "Scenario comparisons support human planning and do not make or recommend consequential employment decisions.");
        return out;
    }
}
