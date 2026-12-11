package com.citisphere.core.planning;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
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
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Plans with approval, separation of duties and an evidence-to-outcome trace. */
@Service
public class WorkforcePlansService {


    private static final List<String> PROPOSER_ACTIONS = List.of("WORKFORCE_PLAN_CREATED", "WORKFORCE_PLAN_UPDATED", "WORKFORCE_PLAN_SUBMITTED");
    private static final String SELF_APPROVAL_MESSAGE = "Separation of duties: you authored, edited or submitted this plan, so an independent Executive must approve it";

    private final Db db;
    private final AuditWriter audit;
    private final WorkforceHistoryService history;
    private final ObjectMapper mapper;

    private static final String PLAN_SELECT = """
            SELECT p.*, d."name" AS "x_dname", o."email" AS "x_oemail", oe."firstName" AS "x_ofirst", oe."lastName" AS "x_olast",
              s."name" AS "x_sname", s."version" AS "x_sversion", s."status" AS "x_sstatus", db."email" AS "x_dbemail",
              rd."id" AS "x_rdId", rd."requiredHeadcount" AS "x_rdHead", rd."status" AS "x_rdStatus", rd."createdAt" AS "x_rdCreated",
              j."id" AS "x_jId", j."title" AS "x_jTitle", j."headcount" AS "x_jHead", j."status" AS "x_jStatus"
            FROM "WorkforcePlan" p LEFT JOIN "Department" d ON d."id" = p."departmentId" LEFT JOIN "User" o ON o."id" = p."ownerUserId"
            LEFT JOIN "Employee" oe ON oe."userId" = o."id" LEFT JOIN "WorkforceScenario" s ON s."id" = p."selectedScenarioId"
            LEFT JOIN "User" db ON db."id" = p."decisionByUserId" LEFT JOIN "RecruitmentDemand" rd ON rd."workforcePlanId" = p."id"
            LEFT JOIN "JobOpening" j ON j."recruitmentDemandId" = rd."id"
            """;

    public WorkforcePlansService(Db db, AuditWriter audit, WorkforceHistoryService history, ObjectMapper mapper) {
        this.db = db;
        this.audit = audit;
        this.history = history;
        this.mapper = mapper;
    }

    private static Access.Scope access(AuthContext auth) {
        Access.requireRole(auth, RoleCode.HR, RoleCode.EXECUTIVE);
        return Access.resolve(auth, EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
    }

    private static Access.Scope decisionAccess(AuthContext auth) {
        Access.requireRole(auth, RoleCode.HR, RoleCode.EXECUTIVE);
        return Access.resolve(auth, EnumSet.of(RoleCode.EXECUTIVE));
    }

    private static String scopeSql(Access.Scope a) {
        return "p.\"organizationId\" = :org" + (a.kind() == Access.Kind.DEPARTMENT ? " AND p.\"departmentId\" = :dept" : "");
    }

    private static LocalDate day(Object instant) {
        return ((Instant) instant).atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static LocalDate date(String v) {
        try {
            return LocalDate.parse(v.substring(0, Math.min(10, v.length())));
        } catch (RuntimeException e) {
            throw ApiException.badRequest("Workforce planning period is invalid");
        }
    }

    private static LocalDate[] period(String startValue, String endValue) {
        LocalDate start = date(startValue);
        LocalDate end = date(endValue);
        if (start.isAfter(end)) throw ApiException.badRequest("Workforce planning period is invalid");
        if (ChronoUnit.DAYS.between(start, end) + 1 > 3653) throw ApiException.badRequest("Workforce planning period cannot exceed 10 years");
        return new LocalDate[] {start, end};
    }

    private Map<String, Object> department(Access.Scope access, String requested) {
        String id = access.kind() == Access.Kind.DEPARTMENT ? access.departmentId() : (requested == null || requested.isEmpty() ? null : requested);
        if (access.kind() == Access.Kind.DEPARTMENT && requested != null && !requested.isEmpty() && !requested.equals(access.departmentId())) throw ApiException.notFound("Department not found");
        if (id == null) return null;
        return db.one("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", access.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Department not found"));
    }

    private Map<String, Object> owner(Access.Scope access, String requested, String fallback) {
        String ownerId = requested == null || requested.isEmpty() ? fallback : requested;
        if (access.kind() == Access.Kind.DEPARTMENT && !ownerId.equals(fallback)) throw ApiException.notFound("Plan owner not found");
        return db.one("SELECT \"id\",\"email\" FROM \"User\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" = 'ACTIVE'", Db.params("id", ownerId, "org", access.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Plan owner not found"));
    }

    private Set<String> proposedPlanIds(String org, String userId, List<Object> planIds) {
        if (planIds.isEmpty()) return Set.of();
        return db.rows("SELECT DISTINCT \"resourceId\" FROM \"AuditLog\" WHERE \"organizationId\" = :org AND \"actorUserId\" = :u AND \"resourceType\" = 'WorkforcePlan' AND \"resourceId\" IN (:ids) AND \"action\" IN (:a)",
                Db.params("org", org, "u", userId, "ids", planIds, "a", PROPOSER_ACTIONS)).stream().map(r -> (String) r.get("resourceId")).collect(Collectors.toSet());
    }

    private static Map<String, Object> eligibility(AuthContext auth, Map<String, Object> plan, boolean proposed) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!"SUBMITTED".equals(String.valueOf(plan.get("status")))) {
            m.put("canApprove", false);
            m.put("canReject", false);
            m.put("reason", "Only a submitted plan can be approved or rejected");
            return m;
        }
        boolean assignment = auth.roles().stream().anyMatch(r -> r.role() == RoleCode.EXECUTIVE && (r.scope() == ScopeType.ORGANIZATION
                || (r.scope() == ScopeType.DEPARTMENT && r.departmentId() != null && r.departmentId().equals(plan.get("departmentId")))));
        if (!assignment) {
            m.put("canApprove", false);
            m.put("canReject", false);
            m.put("reason", "An Executive with scope over this plan decides it");
            return m;
        }
        if (proposed || auth.userId().equals(plan.get("createdByUserId"))) {
            m.put("canApprove", false);
            m.put("canReject", true);
            m.put("reason", SELF_APPROVAL_MESSAGE);
            return m;
        }
        m.put("canApprove", true);
        m.put("canReject", true);
        m.put("reason", null);
        return m;
    }

    private static Map<String, Object> shape(Map<String, Object> r, boolean detail) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) m.put(e.getKey(), e.getValue());
        m.put("department", r.get("departmentId") == null ? null : Db.row("id", r.get("departmentId"), "name", r.get("x_dname")));
        m.put("owner", r.get("x_oemail") == null ? null : Db.row("id", r.get("ownerUserId"), "email", r.get("x_oemail"),
                "employee", r.get("x_ofirst") == null ? null : Db.row("firstName", r.get("x_ofirst"), "lastName", r.get("x_olast"))));
        Map<String, Object> scenario = null;
        if (r.get("selectedScenarioId") != null) {
            scenario = Db.row("id", r.get("selectedScenarioId"), "name", r.get("x_sname"), "version", r.get("x_sversion"));
            if (detail) scenario.put("status", r.get("x_sstatus"));
        }
        m.put("selectedScenario", scenario);
        if (detail) m.put("decisionBy", r.get("decisionByUserId") == null ? null : Db.row("id", r.get("decisionByUserId"), "email", r.get("x_dbemail")));
        m.put("recruitmentDemand", r.get("x_rdId") == null ? null : Db.row("id", r.get("x_rdId"), "requiredHeadcount", r.get("x_rdHead"), "status", r.get("x_rdStatus"),
                "createdAt", r.get("x_rdCreated"), "jobOpening", r.get("x_jId") == null ? null : Db.row("id", r.get("x_jId"), "title", r.get("x_jTitle"), "headcount", r.get("x_jHead"), "status", r.get("x_jStatus"))));
        return m;
    }

    private Map<String, Object> scopedPlan(Access.Scope a, String id) {
        return db.one(PLAN_SELECT + " WHERE p.\"id\" = :id AND " + scopeSql(a), Db.params("id", id, "org", a.organizationId(), "dept", a.departmentId()))
                .orElseThrow(() -> ApiException.notFound("Workforce plan not found"));
    }

    @SuppressWarnings("unchecked")
    private Integer measuredHeadcount(AuthContext auth, String departmentId, String date) {
        try {
            Map<String, Object> h = departmentId != null ? history.headcountForDepartment(auth, departmentId, date, date) : history.headcount(auth, date, date);
            Map<String, Object> range = (Map<String, Object>) h.get("range");
            if (!Boolean.TRUE.equals(range.get("complete"))) return null;
            List<Map<String, Object>> points = (List<Map<String, Object>>) h.get("points");
            if (points.isEmpty()) return null;
            Map<String, Object> last = points.get(points.size() - 1);
            return date.equals(last.get("date")) ? ((Number) last.get("headcount")).intValue() : null;
        } catch (ApiException e) {
            if (e.getStatus() == HttpStatus.BAD_REQUEST) return null;
            throw e;
        }
    }

    private Map<String, Object> directBaseline(AuthContext auth, Map<String, Object> department, String baselineValue) {
        LocalDate baselineDate = date(baselineValue);
        if (baselineDate.isAfter(LocalDate.now(ZoneOffset.UTC))) throw ApiException.badRequest("Workforce plan baseline must be a recorded date, not a future date");
        String d = baselineDate.toString();
        @SuppressWarnings("unchecked")
        Map<String, Object> h = department != null ? history.headcountForDepartment(auth, (String) department.get("id"), d, d) : history.headcount(auth, d, d);
        @SuppressWarnings("unchecked")
        Map<String, Object> range = (Map<String, Object>) h.get("range");
        if (!Boolean.TRUE.equals(range.get("complete"))) throw ApiException.badRequest("Workforce plan baseline is not covered by history; reliable history begins " + range.get("coverageFrom"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> points = (List<Map<String, Object>>) h.get("points");
        Map<String, Object> point = points.isEmpty() ? null : points.get(points.size() - 1);
        if (point == null || !d.equals(point.get("date"))) throw ApiException.badRequest("No reliable workforce baseline exists for the selected date");
        String org = auth.organizationId();
        String deptId = department == null ? null : (String) department.get("id");
        var p = Db.params("org", org, "dept", deptId);
        long openHiring = db.count("SELECT count(*) FROM \"JobOpening\" WHERE \"organizationId\" = :org AND \"status\" = 'OPEN'" + (deptId != null ? " AND \"departmentId\" = :dept" : ""), p);
        List<Map<String, Object>> related = db.rows("SELECT \"id\",\"type\",\"severity\" FROM \"WorkforceInsight\" WHERE \"organizationId\" = :org AND \"status\" = 'OPEN' AND \"departmentId\" " + (deptId != null ? "= :dept" : "IS NULL"), p);
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("source", "WORKFORCE_HISTORY");
        snap.put("date", d);
        snap.put("headcount", point.get("headcount"));
        snap.put("inactive", point.get("inactive"));
        snap.put("historyComplete", true);
        snap.put("historyCoverageFrom", range.get("coverageFrom"));
        snap.put("department", department == null ? null : Db.row("id", department.get("id"), "name", department.get("name")));
        snap.put("openHiringTarget", openHiring);
        snap.put("relatedInsights", related);
        return Db.row("baselineDate", baselineDate, "currentHeadcount", ((Number) point.get("headcount")).intValue(), "snapshot", snap);
    }

    private Map<String, Object> transition(AuthContext auth, String id, String expected, String status, String approvalState, String action, String reason) {
        boolean decision = status.equals("APPROVED") || status.equals("REJECTED");
        Access.Scope a = decision ? decisionAccess(auth) : access(auth);
        var current = scopedPlan(a, id);
        if (!expected.equals(String.valueOf(current.get("status")))) throw ApiException.conflict("Only " + expected + " plans can move to " + status);
        if (status.equals("APPROVED")) {
            Set<String> proposed = proposedPlanIds(a.organizationId(), auth.userId(), List.of(id));
            if (proposed.contains(id) || auth.userId().equals(current.get("createdByUserId"))) throw ApiException.forbidden(SELF_APPROVAL_MESSAGE);
        }
        String clean = reason == null || reason.isBlank() ? null : reason.trim();
        int n = db.update("""
                UPDATE "WorkforcePlan" SET "status" = CAST(:s AS "WorkforcePlanStatus"), "approvalState" = CAST(:as AS "WorkforcePlanApprovalState"),
                "decisionByUserId" = :by, "decisionAt" = CASE WHEN :d THEN now() ELSE NULL END, "decisionReason" = :r, "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "status" = CAST(:e AS "WorkforcePlanStatus")
                """, Db.params("s", status, "as", approvalState, "by", decision ? auth.userId() : null, "d", decision, "r", decision ? clean : null,
                "id", id, "org", a.organizationId(), "e", expected));
        if (n != 1) throw ApiException.conflict("Only " + expected + " plans can move to " + status);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("previousStatus", current.get("status"));
        meta.put("status", status);
        meta.put("previousApprovalState", current.get("approvalState"));
        meta.put("approvalState", approvalState);
        audit.recordWithReason(a.organizationId(), auth.userId(), action, "WorkforcePlan", id, clean, meta);
        return db.one("SELECT * FROM \"WorkforcePlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    private static String decisionReason(JsonNode json) {
        return Body.of(json).req("reason", 500);
    }
    public Map<String, Object> options(AuthContext auth) {
        Access.Scope a = access(auth);
        var p = Db.params("org", a.organizationId(), "dept", a.departmentId(), "user", auth.userId());
        boolean dept = a.kind() == Access.Kind.DEPARTMENT;
        var departments = db.rows("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"organizationId\" = :org" + (dept ? " AND \"id\" = :dept" : "") + " ORDER BY \"name\" ASC", p);
        List<Map<String, Object>> scenarios = new ArrayList<>();
        for (var s : db.rows("""
                SELECT s."id",s."name",s."version",s."departmentId",s."baselineTo",s."result", d."name" AS "x_dname" FROM "WorkforceScenario" s LEFT JOIN "Department" d ON d."id" = s."departmentId"
                WHERE s."organizationId" = :org""" + (dept ? " AND s.\"departmentId\" = :dept" : "") + " AND s.\"isLatest\" = true AND s.\"status\" = 'READY' ORDER BY s.\"updatedAt\" DESC", p)) {
            Map<String, Object> m = new LinkedHashMap<>();
            for (var e : s.entrySet()) if (!e.getKey().equals("x_dname")) m.put(e.getKey(), e.getValue());
            m.put("department", s.get("departmentId") == null ? null : Db.row("id", s.get("departmentId"), "name", s.get("x_dname")));
            scenarios.add(m);
        }
        List<Map<String, Object>> owners = new ArrayList<>();
        for (var u : db.rows("""
                SELECT u."id",u."email",e."firstName" AS "x_f",e."lastName" AS "x_l" FROM "User" u LEFT JOIN "Employee" e ON e."userId" = u."id"
                WHERE u."organizationId" = :org AND u."status" = 'ACTIVE'""" + (dept ? " AND u.\"id\" = :user" : "") + " ORDER BY u.\"email\" ASC", p)) {
            owners.add(Db.row("id", u.get("id"), "email", u.get("email"), "employee", u.get("x_f") == null ? null : Db.row("firstName", u.get("x_f"), "lastName", u.get("x_l"))));
        }
        return Db.row("scope", a.kind().name(), "departments", departments, "scenarios", scenarios, "owners", owners);
    }

    public List<Map<String, Object>> list(AuthContext auth) {
        Access.Scope a = access(auth);
        var rows = db.rows(PLAN_SELECT + " WHERE " + scopeSql(a) + " ORDER BY p.\"updatedAt\" DESC", Db.params("org", a.organizationId(), "dept", a.departmentId()));
        List<Object> submitted = new ArrayList<>();
        for (var r : rows) if ("SUBMITTED".equals(String.valueOf(r.get("status")))) submitted.add(r.get("id"));
        Set<String> proposed = proposedPlanIds(a.organizationId(), auth.userId(), submitted);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            Map<String, Object> m = shape(r, false);
            m.put("decisionEligibility", eligibility(auth, r, proposed.contains((String) r.get("id"))));
            out.add(m);
        }
        return out;
    }

    public Map<String, Object> view(AuthContext auth, String id) {
        Access.Scope a = access(auth);
        var plan = scopedPlan(a, id);
        List<Map<String, Object>> historyRows = new ArrayList<>();
        boolean proposed = false;
        for (var r : db.rows("""
                SELECT l.*, u."email" AS "x_email" FROM "AuditLog" l LEFT JOIN "User" u ON u."id" = l."actorUserId"
                WHERE l."organizationId" = :org AND l."resourceType" = 'WorkforcePlan' AND l."resourceId" = :id ORDER BY l."createdAt" ASC
                """, Db.params("org", a.organizationId(), "id", id))) {
            if (auth.userId().equals(r.get("actorUserId")) && PROPOSER_ACTIONS.contains(String.valueOf(r.get("action")))) proposed = true;
            Map<String, Object> m = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().equals("x_email")) m.put(e.getKey(), e.getValue());
            m.put("actor", r.get("x_email") == null ? null : Map.of("email", r.get("x_email")));
            historyRows.add(m);
        }
        Map<String, Object> out = shape(plan, true);
        out.put("auditHistory", historyRows);
        out.put("decisionEligibility", eligibility(auth, plan, proposed));
        return out;
    }

    public Map<String, Object> trace(AuthContext auth, String id) {
        Access.Scope a = access(auth);
        var plan = scopedPlan(a, id);
        String org = a.organizationId();
        JsonNode snapshot = (JsonNode) plan.get("baselineSnapshot");
        List<Object> insightIds = new ArrayList<>();
        JsonNode related = snapshot != null && snapshot.has("relatedInsights") ? snapshot.get("relatedInsights")
                : (snapshot != null && snapshot.path("scenarioBaseline").has("relatedInsights") ? snapshot.path("scenarioBaseline").get("relatedInsights") : null);
        if (related != null && related.isArray()) for (JsonNode n : related) insightIds.add(n.path("id").asText());
        Object openingId = plan.get("x_jId");
        Map<String, Object> opening = plan.get("x_jId") == null ? null : Db.row("id", plan.get("x_jId"), "title", plan.get("x_jTitle"), "headcount", plan.get("x_jHead"), "status", plan.get("x_jStatus"));
        List<Map<String, Object>> insights = insightIds.isEmpty() ? List.of() : db.rows("""
                SELECT "id","type","severity","status","explanation","detectedAt" FROM "WorkforceInsight" WHERE "id" IN (:ids) AND "organizationId" = :org"""
                + (a.kind() == Access.Kind.DEPARTMENT ? " AND \"departmentId\" = :dept" : ""), Db.params("ids", insightIds, "org", org, "dept", a.departmentId()));
        int filled = 0;
        int reserved = 0;
        Instant first = null;
        Instant last = null;
        if (openingId != null) {
            for (var s : db.rows("SELECT \"stage\", count(*) AS \"n\" FROM \"JobApplication\" WHERE \"organizationId\" = :org AND \"jobOpeningId\" = :j AND \"stage\" IN ('OFFER','HIRED') GROUP BY \"stage\"", Db.params("org", org, "j", openingId))) {
                if ("HIRED".equals(String.valueOf(s.get("stage")))) filled = ((Number) s.get("n")).intValue();
                else reserved = ((Number) s.get("n")).intValue();
            }
            var agg = db.one("SELECT min(\"convertedAt\") AS \"a\", max(\"convertedAt\") AS \"b\" FROM \"JobApplication\" WHERE \"organizationId\" = :org AND \"jobOpeningId\" = :j AND \"stage\" = 'HIRED'", Db.params("org", org, "j", openingId));
            if (agg.isPresent()) {
                first = (Instant) agg.get().get("a");
                last = (Instant) agg.get().get("b");
            }
        }
        var decisionHistory = db.rows("""
                SELECT l."action", l."reason", l."createdAt", u."email" AS "x_email" FROM "AuditLog" l LEFT JOIN "User" u ON u."id" = l."actorUserId"
                WHERE l."organizationId" = :org AND l."resourceType" = 'WorkforcePlan' AND l."resourceId" = :id
                AND l."action" IN ('WORKFORCE_PLAN_SUBMITTED','WORKFORCE_PLAN_APPROVED','WORKFORCE_PLAN_REJECTED') ORDER BY l."createdAt" ASC
                """, Db.params("org", org, "id", id)).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(Db.row("action", r.get("action"), "reason", r.get("reason"), "createdAt", r.get("createdAt")));
            m.put("actor", r.get("x_email") == null ? null : Map.of("email", r.get("x_email")));
            return m;
        }).toList();
        int gap = ((Number) plan.get("workforceGap")).intValue();
        int plannedHires = Math.max(0, gap);
        boolean approved = "APPROVED".equals(String.valueOf(plan.get("approvalState")));
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate periodEnd = day(plan.get("planningPeriodEnd"));
        boolean ended = periodEnd.isBefore(today);
        String measuredOn = (ended ? periodEnd : today).toString();
        Integer actual = measuredHeadcount(auth, (String) plan.get("departmentId"), measuredOn);
        int target = ((Number) plan.get("targetHeadcount")).intValue();
        int baselineHeadcount = ((Number) plan.get("currentHeadcount")).intValue();
        Integer remaining = actual == null ? null : target - actual;
        boolean reached = remaining != null && (gap >= 0 ? remaining <= 0 : remaining >= 0);
        String status = !approved ? "NOT_APPROVED" : actual == null ? "UNVERIFIED" : reached ? "TARGET_MET" : ended ? "GAP_REMAINING" : "IN_PROGRESS";

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("planId", id);
        out.put("name", plan.get("name"));
        out.put("status", plan.get("status"));
        out.put("evidence", Db.row("baselineDate", plan.get("baselineDate"), "baselineHeadcount", baselineHeadcount, "insights", insights,
                "unlinkedReason", insightIds.isEmpty() ? "No workforce insight was recorded when this plan was created." : null));
        out.put("scenario", plan.get("selectedScenarioId") == null ? null : Db.row("id", plan.get("selectedScenarioId"), "name", plan.get("x_sname"), "version", plan.get("x_sversion"), "status", plan.get("x_sstatus")));
        out.put("decision", Db.row("approvalState", plan.get("approvalState"), "decidedAt", plan.get("decisionAt"), "reason", plan.get("decisionReason"), "decidedBy", plan.get("x_dbemail"), "history", decisionHistory));
        out.put("demand", plan.get("x_rdId") == null ? null : Db.row("id", plan.get("x_rdId"), "status", plan.get("x_rdStatus"), "requiredHeadcount", plan.get("x_rdHead"), "createdAt", plan.get("x_rdCreated")));
        out.put("opening", opening);
        Instant decisionAt = (Instant) plan.get("decisionAt");
        out.put("hiring", Db.row("plannedHires", plannedHires, "filled", filled, "reservedByOffers", reserved, "unfilled", Math.max(0, plannedHires - filled), "firstHireAt", first, "lastHireAt", last,
                "daysFromDecisionToLastHire", decisionAt != null && last != null ? (long) Math.ceil((last.toEpochMilli() - decisionAt.toEpochMilli()) / 86_400_000.0) : null));
        Map<String, Object> outcome = new LinkedHashMap<>();
        outcome.put("status", status);
        outcome.put("measuredOn", measuredOn);
        outcome.put("periodEnd", periodEnd.toString());
        outcome.put("periodEnded", ended);
        outcome.put("reviewDue", approved && ended);
        outcome.put("targetHeadcount", target);
        outcome.put("baselineHeadcount", baselineHeadcount);
        outcome.put("actualHeadcount", actual);
        outcome.put("changeSinceBaseline", actual == null ? null : actual - baselineHeadcount);
        outcome.put("remainingGap", remaining);
        outcome.put("explanation", actual == null ? "Workforce history does not cover this date, so the outcome cannot be verified."
                : "Actual headcount is the active workforce in scope on the measured date, from effective-dated workforce facts. It includes every movement in scope, not only hires made under this plan.");
        out.put("outcome", outcome);
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        Access.Scope a = access(auth);
        Body in = Body.of(json);
        String name = in.req("name", 120).trim();
        String description = in.opt("description", 1000);
        String departmentId = in.str("departmentId");
        String scenarioId = in.str("selectedScenarioId");
        LocalDate[] per = period(in.req("planningPeriodStart", 40), in.req("planningPeriodEnd", 40));
        String baselineInput = in.str("baselineDate");
        Integer targetInput = in.integer("targetHeadcount");
        if (targetInput != null && (targetInput < 0 || targetInput > 1_000_000)) throw ApiException.badRequest("targetHeadcount must be between 0 and 1000000");
        Map<String, Object> planOwner = owner(a, in.str("ownerUserId"), auth.userId());
        Map<String, Object> scenario = null;
        if (scenarioId != null && !scenarioId.isEmpty()) {
            scenario = db.one("SELECT * FROM \"WorkforceScenario\" s WHERE s.\"id\" = :id AND " + scopeSql(a).replace("p.", "s."), Db.params("id", scenarioId, "org", a.organizationId(), "dept", a.departmentId()))
                    .orElseThrow(() -> ApiException.notFound("Scenario not found"));
            if (!Boolean.TRUE.equals(scenario.get("isLatest")) || !"READY".equals(String.valueOf(scenario.get("status")))) throw ApiException.badRequest("Only the latest READY scenario can be converted into a workforce plan");
            if (departmentId != null && !departmentId.isEmpty() && !departmentId.equals(scenario.get("departmentId"))) throw ApiException.badRequest("Plan department must match the selected scenario scope");
            if (targetInput != null) throw ApiException.badRequest("Target headcount is derived from the selected scenario");
        }
        Map<String, Object> dept = department(a, scenario != null ? (String) scenario.get("departmentId") : departmentId);
        LocalDate baselineDate;
        int currentHeadcount;
        int target;
        Object snapshot;
        Object allocation = null;
        if (scenario != null) {
            JsonNode result = (JsonNode) scenario.get("result");
            baselineDate = day(scenario.get("baselineTo"));
            currentHeadcount = result.path("baselineHeadcount").asInt();
            target = result.path("workforceTarget").asInt();
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("source", "WORKFORCE_SCENARIO");
            s.put("scenarioId", scenario.get("id"));
            s.put("scenarioName", scenario.get("name"));
            s.put("scenarioVersion", scenario.get("version"));
            s.put("scenarioBaseline", scenario.get("baselineSnapshot"));
            s.put("scenarioResult", scenario.get("result"));
            snapshot = s;
            JsonNode impact = result.path("departmentImpact");
            if ("SCOPED".equals(impact.path("allocation").asText())) allocation = impact;
        } else {
            if (baselineInput == null || baselineInput.isEmpty()) throw ApiException.badRequest("A baseline date is required without a scenario");
            if (targetInput == null) throw ApiException.badRequest("A target headcount is required without a scenario");
            Map<String, Object> b = directBaseline(auth, dept, baselineInput);
            baselineDate = (LocalDate) b.get("baselineDate");
            currentHeadcount = (Integer) b.get("currentHeadcount");
            target = targetInput;
            snapshot = b.get("snapshot");
            if (dept != null) allocation = Db.row("departmentId", dept.get("id"), "departmentName", dept.get("name"), "currentHeadcount", currentHeadcount, "targetHeadcount", target, "gap", target - currentHeadcount);
        }
        if (baselineDate.isAfter(per[0])) throw ApiException.badRequest("Plan baseline date must be on or before the planning period start");
        int gap = target - currentHeadcount;
        Map<String, Object> values = Db.row("organizationId", a.organizationId(), "departmentId", dept == null ? null : dept.get("id"), "selectedScenarioId", scenario == null ? null : scenario.get("id"),
                "name", name, "description", description == null || description.isBlank() ? null : description.trim(), "planningPeriodStart", per[0], "planningPeriodEnd", per[1],
                "baselineDate", baselineDate, "currentHeadcount", currentHeadcount, "targetHeadcount", target, "requiredChange", gap, "workforceGap", gap,
                "baselineSnapshot", mapper.valueToTree(snapshot), "ownerUserId", planOwner.get("id"), "status", "DRAFT", "approvalState", "NOT_SUBMITTED",
                "createdByUserId", auth.userId(), "createdAt", Db.NOW, "updatedAt", Db.NOW);
        if (allocation != null) values.put("departmentAllocation", mapper.valueToTree(allocation));
        String id = db.insert("WorkforcePlan", values);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("departmentId", dept == null ? null : dept.get("id"));
        meta.put("selectedScenarioId", scenario == null ? null : scenario.get("id"));
        meta.put("currentHeadcount", currentHeadcount);
        meta.put("targetHeadcount", target);
        meta.put("workforceGap", gap);
        meta.put("ownerUserId", planOwner.get("id"));
        audit.record(a.organizationId(), auth.userId(), "WORKFORCE_PLAN_CREATED", "WorkforcePlan", id, meta);
        Map<String, Object> out = new LinkedHashMap<>(db.one("SELECT * FROM \"WorkforcePlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
        out.put("department", dept);
        out.put("selectedScenario", scenario == null ? null : Db.row("id", scenario.get("id"), "name", scenario.get("name"), "version", scenario.get("version")));
        return out;
    }

    @Transactional
    public Map<String, Object> update(AuthContext auth, String id, JsonNode json) {
        Access.Scope a = access(auth);
        Body in = Body.of(json);
        var current = scopedPlan(a, id);
        String status = String.valueOf(current.get("status"));
        if (!status.equals("DRAFT") && !status.equals("REJECTED")) throw ApiException.conflict("Only DRAFT or REJECTED plans can be updated");
        Integer targetInput = in.integer("targetHeadcount");
        if (targetInput != null && (targetInput < 0 || targetInput > 1_000_000)) throw ApiException.badRequest("targetHeadcount must be between 0 and 1000000");
        int currentTarget = ((Number) current.get("targetHeadcount")).intValue();
        if (current.get("selectedScenarioId") != null && targetInput != null && targetInput != currentTarget) throw ApiException.badRequest("Scenario-derived target headcount cannot be changed on the workforce plan");
        String start = in.has("planningPeriodStart") ? in.req("planningPeriodStart", 40) : day(current.get("planningPeriodStart")).toString();
        String end = in.has("planningPeriodEnd") ? in.req("planningPeriodEnd", 40) : day(current.get("planningPeriodEnd")).toString();
        LocalDate[] per = period(start, end);
        if (day(current.get("baselineDate")).isAfter(per[0])) throw ApiException.badRequest("Plan baseline date must be on or before the planning period start");
        Map<String, Object> planOwner = owner(a, in.str("ownerUserId"), (String) current.get("ownerUserId"));
        int target = targetInput != null ? targetInput : currentTarget;
        int currentHeadcount = ((Number) current.get("currentHeadcount")).intValue();
        int gap = target - currentHeadcount;
        JsonNode allocation = current.get("departmentId") == null ? null
                : mapper.valueToTree(Db.row("departmentId", current.get("departmentId"), "departmentName", current.get("x_dname"), "currentHeadcount", currentHeadcount, "targetHeadcount", target, "gap", gap));
        String name = in.has("name") ? in.req("name", 120).trim() : (String) current.get("name");
        String description = in.has("description") ? in.opt("description", 1000) : (String) current.get("description");
        int n = db.update("""
                UPDATE "WorkforcePlan" SET "name" = :name, "description" = :desc, "planningPeriodStart" = :ps, "planningPeriodEnd" = :pe, "targetHeadcount" = :t,
                "requiredChange" = :g, "workforceGap" = :g, "departmentAllocation" = COALESCE(CAST(:alloc AS jsonb), "departmentAllocation"), "ownerUserId" = :owner,
                "status" = 'DRAFT', "approvalState" = 'NOT_SUBMITTED', "decisionByUserId" = NULL, "decisionAt" = NULL, "decisionReason" = NULL, "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "status" IN ('DRAFT','REJECTED')
                """, Db.params("name", name, "desc", description == null || description.isBlank() ? null : description.trim(), "ps", per[0], "pe", per[1], "t", target, "g", gap,
                "alloc", allocation == null ? null : allocation.toString(), "owner", planOwner.get("id"), "id", id, "org", a.organizationId()));
        if (n != 1) throw ApiException.conflict("Only DRAFT or REJECTED plans can be updated");
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("previousTargetHeadcount", currentTarget);
        meta.put("targetHeadcount", target);
        meta.put("previousWorkforceGap", current.get("workforceGap"));
        meta.put("workforceGap", gap);
        meta.put("previousOwnerUserId", current.get("ownerUserId"));
        meta.put("ownerUserId", planOwner.get("id"));
        audit.record(a.organizationId(), auth.userId(), "WORKFORCE_PLAN_UPDATED", "WorkforcePlan", id, meta);
        return db.one("SELECT * FROM \"WorkforcePlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> submit(String id) {
        return transition(CurrentUser.require(), id, "DRAFT", "SUBMITTED", "PENDING", "WORKFORCE_PLAN_SUBMITTED", null);
    }

    @Transactional
    public Map<String, Object> approve(String id, JsonNode json) {
        return transition(CurrentUser.require(), id, "SUBMITTED", "APPROVED", "APPROVED", "WORKFORCE_PLAN_APPROVED", decisionReason(json));
    }

    @Transactional
    public Map<String, Object> reject(String id, JsonNode json) {
        return transition(CurrentUser.require(), id, "SUBMITTED", "REJECTED", "REJECTED", "WORKFORCE_PLAN_REJECTED", decisionReason(json));
    }

    @Transactional
    public Map<String, Object> archive(AuthContext auth, String id, JsonNode json) {
        Access.Scope a = access(auth);
        String reason = Body.of(json == null ? mapper.createObjectNode() : json).opt("reason", 500);
        var current = scopedPlan(a, id);
        String status = String.valueOf(current.get("status"));
        if (status.equals("ARCHIVED")) throw ApiException.conflict("Workforce plan is already archived");
        if (status.equals("SUBMITTED")) throw ApiException.conflict("Submitted workforce plans must be approved or rejected before archiving");
        if ("OPEN".equals(String.valueOf(current.get("x_rdStatus")))) throw ApiException.conflict("A plan with recruitment demand still being executed cannot be archived");
        int n = db.update("UPDATE \"WorkforcePlan\" SET \"status\" = 'ARCHIVED', \"updatedAt\" = now() WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" = CAST(:s AS \"WorkforcePlanStatus\")",
                Db.params("id", id, "org", a.organizationId(), "s", status));
        if (n != 1) throw ApiException.conflict("The workforce plan changed while archiving it");
        audit.recordWithReason(a.organizationId(), auth.userId(), "WORKFORCE_PLAN_ARCHIVED", "WorkforcePlan", id, reason == null || reason.isBlank() ? null : reason.trim(),
                Db.row("previousStatus", status, "status", "ARCHIVED"));
        return db.one("SELECT * FROM \"WorkforcePlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }
}
