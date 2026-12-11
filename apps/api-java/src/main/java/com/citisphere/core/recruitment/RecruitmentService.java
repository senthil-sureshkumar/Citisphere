package com.citisphere.core.recruitment;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.common.Outbox;
import com.citisphere.core.common.Runtime;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.JobStatus;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.citisphere.core.security.SessionTokens;
import com.citisphere.core.workforce.WorkforceFacts;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** HR manages; executives read demand and openings by scope. */
@Service
public class RecruitmentService {


    private final Db db;
    private final AuditWriter audit;
    private final Outbox outbox;
    private final WorkforceFacts facts;

    public RecruitmentService(Db db, AuditWriter audit, Outbox outbox, WorkforceFacts facts) {
        this.db = db;
        this.audit = audit;
        this.outbox = outbox;
        this.facts = facts;
    }

    private static AuthContext as(RoleCode... roles) {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, roles);
        return auth;
    }

    private static boolean canManage(AuthContext a) {
        return Access.isOrganizationHr(a);
    }

    private static void ensureManage(AuthContext a) {
        if (!canManage(a)) throw ApiException.forbidden("Organization HR access is required");
    }

    private static String departmentScope(AuthContext a) {
        return a.roles().stream().filter(r -> r.role() == RoleCode.EXECUTIVE && r.scope() == ScopeType.DEPARTMENT)
                .map(AuthContext.RoleView::departmentId).findFirst().orElse(null);
    }

    private Map<String, Map<String, Integer>> seatUsage(String org, List<Object> jobIds) {
        Map<String, Map<String, Integer>> usage = new HashMap<>();
        if (jobIds.isEmpty()) return usage;
        for (var g : db.rows("""
                SELECT "jobOpeningId", "stage", count(*) AS "n" FROM "JobApplication"
                WHERE "organizationId" = :org AND "jobOpeningId" IN (:ids) AND "stage" IN ('OFFER','HIRED') GROUP BY "jobOpeningId","stage"
                """, Db.params("org", org, "ids", jobIds))) {
            var e = usage.computeIfAbsent((String) g.get("jobOpeningId"), k -> new HashMap<>(Map.of("reservedByOffers", 0, "filled", 0)));
            e.put("OFFER".equals(String.valueOf(g.get("stage"))) ? "reservedByOffers" : "filled", ((Number) g.get("n")).intValue());
        }
        return usage;
    }

    private static Map<String, Object> capacity(int approved, Map<String, Integer> used) {
        int reserved = used == null ? 0 : used.get("reservedByOffers");
        int filled = used == null ? 0 : used.get("filled");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("approved", approved);
        m.put("reservedByOffers", reserved);
        m.put("filled", filled);
        m.put("available", Math.max(0, approved - reserved - filled));
        return m;
    }

    private static Map<String, Object> pair(Object id, Object name) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", name);
        return m;
    }

    /* ---------------- jobs ---------------- */

    private Map<String, Object> jobView(Map<String, Object> r) {
        Map<String, Object> job = new LinkedHashMap<>();
        for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) job.put(e.getKey(), e.getValue());
        return job;
    }

    private boolean departmentExists(String id, String org) {
        return db.count("SELECT count(*) FROM \"Department\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org)) > 0;
    }
    public List<Map<String, Object>> demands() {
        AuthContext auth = as(RoleCode.HR, RoleCode.EXECUTIVE);
        Access.Scope s = Access.resolve(auth, java.util.EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
        String where = s.kind() == Access.Kind.DEPARTMENT ? " AND d.\"departmentId\" = :dept" : "";
        List<Map<String, Object>> rows = db.rows("""
                SELECT d.*, dep."name" AS "x_depName", p."id" AS "x_pId", p."name" AS "x_pName", p."status" AS "x_pStatus", p."workforceGap" AS "x_pGap",
                       p."planningPeriodStart" AS "x_pStart", p."planningPeriodEnd" AS "x_pEnd",
                       j."id" AS "x_jId", j."title" AS "x_jTitle", j."headcount" AS "x_jHead", j."status" AS "x_jStatus", j."createdAt" AS "x_jCreated",
                       u."id" AS "x_uId", u."email" AS "x_uEmail"
                FROM "RecruitmentDemand" d LEFT JOIN "Department" dep ON dep."id" = d."departmentId"
                JOIN "WorkforcePlan" p ON p."id" = d."workforcePlanId" LEFT JOIN "JobOpening" j ON j."recruitmentDemandId" = d."id"
                LEFT JOIN "User" u ON u."id" = d."createdByUserId"
                WHERE d."organizationId" = :org""" + where + " ORDER BY d.\"createdAt\" DESC", Db.params("org", s.organizationId(), "dept", s.departmentId()));
        List<Object> jobIds = new ArrayList<>();
        for (var r : rows) if (r.get("x_jId") != null) jobIds.add(r.get("x_jId"));
        var usage = seatUsage(s.organizationId(), jobIds);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            Map<String, Object> d = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) d.put(e.getKey(), e.getValue());
            d.put("department", r.get("departmentId") == null ? null : pair(r.get("departmentId"), r.get("x_depName")));
            Map<String, Object> plan = new LinkedHashMap<>();
            plan.put("id", r.get("x_pId"));
            plan.put("name", r.get("x_pName"));
            plan.put("status", r.get("x_pStatus"));
            plan.put("workforceGap", r.get("x_pGap"));
            plan.put("planningPeriodStart", r.get("x_pStart"));
            plan.put("planningPeriodEnd", r.get("x_pEnd"));
            d.put("workforcePlan", plan);
            Map<String, Object> job = null;
            if (r.get("x_jId") != null) {
                job = new LinkedHashMap<>();
                job.put("id", r.get("x_jId"));
                job.put("title", r.get("x_jTitle"));
                job.put("headcount", r.get("x_jHead"));
                job.put("status", r.get("x_jStatus"));
                job.put("createdAt", r.get("x_jCreated"));
            }
            d.put("jobOpening", job);
            d.put("createdBy", r.get("x_uId") == null ? null : Map.of("id", r.get("x_uId"), "email", r.get("x_uEmail")));
            d.put("capacity", capacity(((Number) r.get("requiredHeadcount")).intValue(), job == null ? null : usage.get((String) job.get("id"))));
            out.add(d);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createDemand(String planId) {
        AuthContext auth = as(RoleCode.HR);
        Access.Scope access = Access.requireOrganizationHr(auth);
        var plan = db.one("SELECT * FROM \"WorkforcePlan\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", planId, "org", access.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Workforce plan not found"));
        if (!"APPROVED".equals(String.valueOf(plan.get("status")))) throw ApiException.conflict("Only an APPROVED workforce plan can create recruitment demand");
        int gap = ((Number) plan.get("workforceGap")).intValue();
        if (gap <= 0) throw ApiException.badRequest("Recruitment demand requires a positive workforce gap");
        if (db.count("SELECT count(*) FROM \"RecruitmentDemand\" WHERE \"workforcePlanId\" = :p", Db.params("p", planId)) > 0) {
            throw ApiException.conflict("Recruitment demand already exists for this workforce plan");
        }
        Map<String, Object> values = Db.row("organizationId", access.organizationId(), "departmentId", plan.get("departmentId"), "workforcePlanId", planId,
                "requiredHeadcount", gap, "createdByUserId", auth.userId(), "status", "OPEN", "createdAt", Db.NOW, "updatedAt", Db.NOW);
        if (plan.get("teamAllocation") != null) values.put("teamAllocation", plan.get("teamAllocation"));
        String id = db.insert("RecruitmentDemand", values);
        Map<String, Object> m1 = new LinkedHashMap<>();
        m1.put("workforcePlanId", planId);
        m1.put("departmentId", plan.get("departmentId"));
        m1.put("requiredHeadcount", gap);
        audit.record(access.organizationId(), auth.userId(), "RECRUITMENT_DEMAND_CREATED", "RecruitmentDemand", id, m1);
        audit.record(access.organizationId(), auth.userId(), "WORKFORCE_PLAN_RECRUITMENT_LINKED", "WorkforcePlan", planId,
                Map.of("recruitmentDemandId", id, "requiredHeadcount", gap));
        Map<String, Object> out = new LinkedHashMap<>(db.byId("RecruitmentDemand", id));
        out.put("department", plan.get("departmentId") == null ? null
                : db.one("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"id\" = :id", Db.params("id", plan.get("departmentId"))).orElse(null));
        out.put("workforcePlan", Db.row("id", planId, "name", plan.get("name"), "status", plan.get("status"), "workforceGap", gap));
        return out;
    }

    public List<Map<String, Object>> jobs() {
        AuthContext auth = as(RoleCode.HR, RoleCode.EXECUTIVE);
        String dept = departmentScope(auth);
        String where = canManage(auth) ? "" : dept != null ? " AND j.\"departmentId\" = :dept" : " AND j.\"id\" = '__none__'";
        List<Map<String, Object>> rows = db.rows("""
                SELECT j.*, (SELECT count(*) FROM "JobApplication" a WHERE a."jobOpeningId" = j."id") AS "x_n",
                       dep."id" AS "dep_id", dep."organizationId" AS "dep_org", dep."code" AS "dep_code", dep."name" AS "dep_name",
                       dep."createdAt" AS "dep_created", dep."updatedAt" AS "dep_updated",
                       d."id" AS "x_dId", d."requiredHeadcount" AS "x_dHead", p."id" AS "x_pId", p."name" AS "x_pName"
                FROM "JobOpening" j LEFT JOIN "Department" dep ON dep."id" = j."departmentId"
                LEFT JOIN "RecruitmentDemand" d ON d."id" = j."recruitmentDemandId" LEFT JOIN "WorkforcePlan" p ON p."id" = d."workforcePlanId"
                WHERE j."organizationId" = :org""" + where + " ORDER BY j.\"createdAt\" DESC", Db.params("org", auth.organizationId(), "dept", dept));
        List<Object> ids = new ArrayList<>();
        for (var r : rows) ids.add(r.get("id"));
        var usage = seatUsage(auth.organizationId(), ids);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            Map<String, Object> job = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("x_") && !e.getKey().startsWith("dep_")) job.put(e.getKey(), e.getValue());
            Map<String, Object> dep = null;
            if (r.get("dep_id") != null) {
                dep = new LinkedHashMap<>();
                dep.put("id", r.get("dep_id"));
                dep.put("organizationId", r.get("dep_org"));
                dep.put("code", r.get("dep_code"));
                dep.put("name", r.get("dep_name"));
                dep.put("createdAt", r.get("dep_created"));
                dep.put("updatedAt", r.get("dep_updated"));
            }
            job.put("department", dep);
            job.put("recruitmentDemand", r.get("x_dId") == null ? null
                    : Db.row("id", r.get("x_dId"), "requiredHeadcount", r.get("x_dHead"), "workforcePlan", pair(r.get("x_pId"), r.get("x_pName"))));
            job.put("_count", Map.of("applications", r.get("x_n")));
            job.put("capacity", capacity(((Number) r.get("headcount")).intValue(), usage.get((String) r.get("id"))));
            out.add(job);
        }
        return out;
    }

    public List<Map<String, Object>> applications() {
        AuthContext auth = as(RoleCode.HR);
        Access.requireOrganizationHr(auth);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT a.*, c."organizationId" AS "c_org", c."firstName" AS "c_firstName", c."lastName" AS "c_lastName", c."email" AS "c_email",
                       c."phone" AS "c_phone", c."source" AS "c_source", c."createdAt" AS "c_createdAt", c."updatedAt" AS "c_updatedAt",
                       e."id" AS "e_id", e."employeeNumber" AS "e_num", e."status" AS "e_status",
                       j."id" AS "j_id", j."title" AS "j_title", j."departmentId" AS "j_dept", dep."name" AS "j_depName"
                FROM "JobApplication" a JOIN "Candidate" c ON c."id" = a."candidateId" LEFT JOIN "Employee" e ON e."id" = a."employeeId"
                JOIN "JobOpening" j ON j."id" = a."jobOpeningId" LEFT JOIN "Department" dep ON dep."id" = j."departmentId"
                WHERE a."organizationId" = :org ORDER BY a."appliedAt" DESC
                """, Db.params("org", auth.organizationId()))) {
            Map<String, Object> app = new LinkedHashMap<>();
            for (var e : r.entrySet()) {
                String k = e.getKey();
                if (!k.startsWith("c_") && !k.startsWith("e_") && !k.startsWith("j_")) app.put(k, e.getValue());
            }
            Map<String, Object> cand = new LinkedHashMap<>();
            cand.put("id", r.get("candidateId"));
            cand.put("organizationId", r.get("c_org"));
            cand.put("firstName", r.get("c_firstName"));
            cand.put("lastName", r.get("c_lastName"));
            cand.put("email", r.get("c_email"));
            cand.put("phone", r.get("c_phone"));
            cand.put("source", r.get("c_source"));
            cand.put("createdAt", r.get("c_createdAt"));
            cand.put("updatedAt", r.get("c_updatedAt"));
            app.put("candidate", cand);
            app.put("employee", r.get("e_id") == null ? null : Db.row("id", r.get("e_id"), "employeeNumber", r.get("e_num"), "status", r.get("e_status")));
            app.put("jobOpening", Db.row("id", r.get("j_id"), "title", r.get("j_title"), "departmentId", r.get("j_dept"),
                    "department", r.get("j_dept") == null ? null : pair(r.get("j_dept"), r.get("j_depName"))));
            out.add(app);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createJob(JsonNode json) {
        AuthContext auth = as(RoleCode.HR);
        ensureManage(auth);
        Body in = Body.of(json);
        String title = in.req("title", 120).trim();
        String description = in.req("description", 2000).trim();
        String location = in.req("location", 120).trim();
        String employmentType = in.req("employmentType", 80).trim();
        Integer headcount = in.has("headcount") && !in.isNull("headcount") ? in.integer("headcount") : Integer.valueOf(1);
        if (headcount == null || headcount < 1) throw ApiException.badRequest("headcount must not be less than 1");
        String inputDept = in.str("departmentId");
        String demandId = in.str("recruitmentDemandId");
        JobStatus status = in.has("status") && !in.isNull("status") ? in.enumVal("status", JobStatus.class, true) : JobStatus.DRAFT;
        String org = auth.organizationId();
        Map<String, Object> demand = null;
        if (demandId != null && !demandId.isEmpty()) {
            demand = db.one("""
                    SELECT d.*, p."status" AS "x_pStatus", p."id" AS "x_pId", (SELECT count(*) FROM "JobOpening" j WHERE j."recruitmentDemandId" = d."id") AS "x_jobs"
                    FROM "RecruitmentDemand" d JOIN "WorkforcePlan" p ON p."id" = d."workforcePlanId" WHERE d."id" = :id AND d."organizationId" = :org
                    """, Db.params("id", demandId, "org", org)).orElseThrow(() -> ApiException.notFound("Recruitment demand not found"));
            if (((Number) demand.get("x_jobs")).intValue() > 0) throw ApiException.conflict("A job opening already exists for this recruitment demand");
            if (!"OPEN".equals(String.valueOf(demand.get("status")))) throw ApiException.conflict("Only open recruitment demand can create a job opening");
            if (!"APPROVED".equals(String.valueOf(demand.get("x_pStatus")))) throw ApiException.conflict("Recruitment demand must remain linked to an approved workforce plan");
            if (headcount != ((Number) demand.get("requiredHeadcount")).intValue()) throw ApiException.badRequest("Job-opening headcount must match the approved recruitment demand");
            if (demand.get("departmentId") != null && !demand.get("departmentId").equals(inputDept)) {
                throw ApiException.badRequest("Job-opening department must match the recruitment demand");
            }
        }
        String departmentId = demand != null && demand.get("departmentId") != null ? (String) demand.get("departmentId") : (inputDept == null || inputDept.isEmpty() ? null : inputDept);
        if (departmentId != null && !departmentExists(departmentId, org)) throw ApiException.notFound("Department not found");
        String id = db.insert("JobOpening", Db.row("organizationId", org, "departmentId", departmentId, "recruitmentDemandId", demand == null ? null : demand.get("id"),
                "title", title, "description", description, "location", location, "employmentType", employmentType, "headcount", headcount,
                "status", status, "createdByUserId", auth.userId(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("title", title);
        meta.put("headcount", headcount);
        meta.put("recruitmentDemandId", demand == null ? null : demand.get("id"));
        meta.put("workforcePlanId", demand == null ? null : demand.get("x_pId"));
        audit.record(org, auth.userId(), "JOB_OPENING_CREATED", "JobOpening", id, meta);
        if (demand != null) {
            audit.record(org, auth.userId(), "RECRUITMENT_DEMAND_JOB_OPENING_LINKED", "RecruitmentDemand", (String) demand.get("id"),
                    Db.row("jobOpeningId", id, "workforcePlanId", demand.get("x_pId"), "headcount", headcount));
        }
        Map<String, Object> out = new LinkedHashMap<>(db.byId("JobOpening", id));
        out.put("department", departmentId == null ? null
                : db.one("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"id\" = :id", Db.params("id", departmentId)).orElse(null));
        if (demand == null) {
            out.put("recruitmentDemand", null);
        } else {
            var plan = db.one("SELECT \"id\",\"name\" FROM \"WorkforcePlan\" WHERE \"id\" = :id", Db.params("id", demand.get("x_pId"))).orElseThrow();
            out.put("recruitmentDemand", Db.row("id", demand.get("id"), "requiredHeadcount", demand.get("requiredHeadcount"), "workforcePlan", plan));
        }
        return out;
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> updateJob(String id, JsonNode json) {
        AuthContext auth = as(RoleCode.HR);
        ensureManage(auth);
        Body in = Body.of(json);
        String title = in.optNonEmpty("title", 120);
        String description = in.optNonEmpty("description", 2000);
        String location = in.optNonEmpty("location", 120);
        String employmentType = in.optNonEmpty("employmentType", 80);
        String departmentId = in.str("departmentId");
        JobStatus status = in.enumVal("status", JobStatus.class, false);
        String org = auth.organizationId();
        var job = db.one("SELECT * FROM \"JobOpening\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Job opening not found"));
        if (job.get("recruitmentDemandId") != null && in.has("departmentId")) {
            var demand = db.one("SELECT \"departmentId\" FROM \"RecruitmentDemand\" WHERE \"id\" = :id AND \"organizationId\" = :org",
                    Db.params("id", job.get("recruitmentDemandId"), "org", org)).orElseThrow(() -> ApiException.notFound("Recruitment demand not found"));
            if (demand.get("departmentId") != null && !demand.get("departmentId").equals(departmentId)) {
                throw ApiException.badRequest("Job-opening department must match the recruitment demand");
            }
        }
        if (departmentId != null && !departmentId.isEmpty() && !departmentExists(departmentId, org)) throw ApiException.notFound("Department not found");
        String currentStatus = String.valueOf(job.get("status"));
        if (status == JobStatus.OPEN && !currentStatus.equals("OPEN")) {
            long filled = db.count("SELECT count(*) FROM \"JobApplication\" WHERE \"jobOpeningId\" = :id AND \"stage\" = 'HIRED'", Db.params("id", id));
            if (filled >= ((Number) job.get("headcount")).intValue()) {
                throw ApiException.conflict("A filled job opening cannot be reopened beyond its approved headcount");
            }
            if (job.get("recruitmentDemandId") != null) {
                var d = db.one("""
                        SELECT d."status", p."status" AS "ps" FROM "RecruitmentDemand" d JOIN "WorkforcePlan" p ON p."id" = d."workforcePlanId"
                        WHERE d."id" = :id AND d."organizationId" = :org
                        """, Db.params("id", job.get("recruitmentDemandId"), "org", org));
                if (d.isEmpty() || !"OPEN".equals(String.valueOf(d.get().get("status"))) || !"APPROVED".equals(String.valueOf(d.get().get("ps")))) {
                    throw ApiException.conflict("This job opening is no longer backed by open approved recruitment demand");
                }
            }
        }
        db.update("""
                UPDATE "JobOpening" SET "title" = COALESCE(:t, "title"), "description" = COALESCE(:d, "description"), "location" = COALESCE(:l, "location"),
                "employmentType" = COALESCE(:e, "employmentType"), "departmentId" = CASE WHEN :setDept THEN :dept ELSE "departmentId" END,
                "status" = COALESCE(CAST(:s AS "JobStatus"), "status"), "updatedAt" = now() WHERE "id" = :id
                """, Db.params("t", title == null ? null : title.trim(), "d", description == null ? null : description.trim(), "l", location == null ? null : location.trim(),
                "e", employmentType == null ? null : employmentType.trim(), "setDept", in.has("departmentId"), "dept", departmentId == null || departmentId.isEmpty() ? null : departmentId,
                "s", status == null ? null : status.name(), "id", id));
        var updated = db.byId("JobOpening", id);
        audit.record(org, auth.userId(), "JOB_OPENING_UPDATED", "JobOpening", id, Db.row("previousStatus", currentStatus, "status", String.valueOf(updated.get("status"))));
        return updated;
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> createApplication(JsonNode json) {
        AuthContext auth = as(RoleCode.HR);
        ensureManage(auth);
        Body in = Body.of(json);
        String jobId = in.req("jobOpeningId", 200);
        String first = in.req("firstName", 200).trim();
        String last = in.req("lastName", 200).trim();
        String email = in.email("email", true).trim().toLowerCase();
        String phone = in.str("phone");
        String source = in.req("source", 200).trim();
        String note = in.opt("note", 1000);
        String org = auth.organizationId();
        var job = db.one("SELECT * FROM \"JobOpening\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", jobId, "org", org))
                .orElseThrow(() -> ApiException.notFound("Job opening not found"));
        if (!"OPEN".equals(String.valueOf(job.get("status")))) throw ApiException.conflict("Applications can only be added to an open job");
        db.update("""
                INSERT INTO "Candidate" ("id","organizationId","firstName","lastName","email","phone","source","createdAt","updatedAt")
                VALUES (:id,:org,:f,:l,:e,:p,:s,now(),now())
                ON CONFLICT ("organizationId","email") DO UPDATE SET "firstName" = :f, "lastName" = :l, "phone" = :p, "source" = :s, "updatedAt" = now()
                """, Db.params("id", Ids.newId(), "org", org, "f", first, "l", last, "e", email, "p", phone == null || phone.isBlank() ? null : phone.trim(), "s", source));
        var candidate = db.one("SELECT * FROM \"Candidate\" WHERE \"organizationId\" = :org AND \"email\" = :e", Db.params("org", org, "e", email)).orElseThrow();
        if (db.count("SELECT count(*) FROM \"JobApplication\" WHERE \"organizationId\" = :org AND \"jobOpeningId\" = :j AND \"candidateId\" = :c",
                Db.params("org", org, "j", jobId, "c", candidate.get("id"))) > 0) {
            throw ApiException.conflict("This candidate already has an application for the job");
        }
        String id = db.insert("JobApplication", Db.row("organizationId", org, "jobOpeningId", jobId, "candidateId", candidate.get("id"),
                "note", note == null || note.isBlank() ? null : note.trim(), "stage", "APPLIED", "appliedAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(org, auth.userId(), "JOB_APPLICATION_CREATED", "JobApplication", id, Db.row("candidateId", candidate.get("id"), "jobOpeningId", jobId));
        Map<String, Object> out = new LinkedHashMap<>(db.byId("JobApplication", id));
        out.put("candidate", candidate);
        out.put("jobOpening", job);
        return out;
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> updateStage(String id, JsonNode json) {
        AuthContext auth = as(RoleCode.HR);
        ensureManage(auth);
        Body in = Body.of(json);
        String stage = in.oneOf("stage", true, "APPLIED", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED");
        String note = in.opt("note", 1000);
        Map<String, List<String>> transitions = Map.of("APPLIED", List.of("SCREENING", "REJECTED"), "SCREENING", List.of("INTERVIEW", "REJECTED"),
                "INTERVIEW", List.of("OFFER", "REJECTED"), "OFFER", List.of("REJECTED"), "HIRED", List.of(), "REJECTED", List.of());
        String org = auth.organizationId();
        var app = db.one("""
                SELECT a.*, j."status" AS "x_jStatus", j."headcount" AS "x_jHead" FROM "JobApplication" a JOIN "JobOpening" j ON j."id" = a."jobOpeningId"
                WHERE a."id" = :id AND a."organizationId" = :org
                """, Db.params("id", id, "org", org)).orElseThrow(() -> ApiException.notFound("Application not found"));
        String current = String.valueOf(app.get("stage"));
        if (!transitions.getOrDefault(current, List.of()).contains(stage)) {
            throw ApiException.badRequest(stage.equals("HIRED") ? "Use candidate conversion to complete a hire" : "An application cannot move from " + current + " to " + stage);
        }
        if (!stage.equals("REJECTED") && !"OPEN".equals(String.valueOf(app.get("x_jStatus")))) throw ApiException.conflict("Only rejection is available after a job opening closes");
        if (stage.equals("OFFER")) {
            long inUse = db.count("SELECT count(*) FROM \"JobApplication\" WHERE \"jobOpeningId\" = :j AND \"stage\" IN ('OFFER','HIRED')", Db.params("j", app.get("jobOpeningId")));
            if (inUse >= ((Number) app.get("x_jHead")).intValue()) {
                throw ApiException.conflict("Approved capacity for this opening is fully reserved by outstanding offers and hires. "
                        + "Resolve an outstanding offer, or request more capacity through a new workforce plan.");
            }
        }
        int moved = db.update("""
                UPDATE "JobApplication" SET "stage" = CAST(:s AS "ApplicationStage"), "note" = COALESCE(:n, "note"), "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "stage" = CAST(:cur AS "ApplicationStage")
                """, Db.params("s", stage, "n", note == null || note.isBlank() ? null : note.trim(), "id", id, "org", org, "cur", current));
        if (moved != 1) throw ApiException.conflict("The application changed while updating its stage");
        audit.record(org, auth.userId(), "APPLICATION_STAGE_CHANGED", "JobApplication", id, Map.of("from", current, "to", stage));
        return db.byId("JobApplication", id);
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> convert(String id, JsonNode json) {
        AuthContext auth = as(RoleCode.HR);
        ensureManage(auth);
        Body in = Body.of(json);
        String number = in.req("employeeNumber", 40).trim();
        Instant startDate = in.date("startDate", true);
        String inputDept = in.str("departmentId");
        String managerId = in.str("managerId");
        String templateId = in.str("templateId");
        String jobTitleInput = in.optNonEmpty("jobTitle", 120);
        String org = auth.organizationId();
        var app = db.one("""
                SELECT a.*, c."firstName" AS "c_first", c."lastName" AS "c_last", c."email" AS "c_email", j."title" AS "j_title", j."status" AS "j_status",
                       j."departmentId" AS "j_dept", j."headcount" AS "j_head", j."recruitmentDemandId" AS "j_demand"
                FROM "JobApplication" a JOIN "Candidate" c ON c."id" = a."candidateId" JOIN "JobOpening" j ON j."id" = a."jobOpeningId"
                WHERE a."id" = :id AND a."organizationId" = :org
                """, Db.params("id", id, "org", org)).orElseThrow(() -> ApiException.notFound("Application not found"));
        if (app.get("employeeId") != null) throw ApiException.conflict("This candidate is already connected to an employee record");
        if (!"OFFER".equals(String.valueOf(app.get("stage")))) throw ApiException.badRequest("Move the candidate to offer before creating an employee record");
        if (!"OPEN".equals(String.valueOf(app.get("j_status")))) throw ApiException.conflict("The candidate cannot be hired into a job that is not open");
        if (app.get("j_dept") != null && inputDept != null && !inputDept.isEmpty() && !inputDept.equals(app.get("j_dept"))) {
            throw ApiException.badRequest("Employee department must match the approved job opening");
        }
        String departmentId = inputDept != null && !inputDept.isEmpty() ? inputDept : (String) app.get("j_dept");
        if (departmentId == null) throw ApiException.badRequest("Select a department for the new employee");
        var department = db.one("SELECT * FROM \"Department\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", departmentId, "org", org))
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        if (managerId != null && !managerId.isEmpty() && db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", managerId, "org", org)) == 0) {
            throw ApiException.notFound("Manager not found");
        }
        String email = (String) app.get("c_email");
        if (db.count("SELECT count(*) FROM \"User\" WHERE \"organizationId\" = :org AND \"email\" = :e", Db.params("org", org, "e", email)) > 0) {
            throw ApiException.conflict("An account with this candidate email already exists");
        }
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"organizationId\" = :org AND \"employeeNumber\" = :n", Db.params("org", org, "n", number)) > 0) {
            throw ApiException.conflict("Employee number is already in use");
        }
        Map<String, Object> template;
        if (templateId != null && !templateId.isEmpty()) {
            template = db.one("SELECT * FROM \"LifecycleTemplate\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"type\" = 'ONBOARDING' AND \"active\" = true",
                    Db.params("id", templateId, "org", org)).orElseThrow(() -> ApiException.notFound("Active onboarding template not found"));
        } else {
            template = db.one("SELECT * FROM \"LifecycleTemplate\" WHERE \"organizationId\" = :org AND \"type\" = 'ONBOARDING' AND \"active\" = true ORDER BY \"createdAt\" ASC LIMIT 1",
                    Db.params("org", org)).orElse(null);
        }
        List<Map<String, Object>> tasks = new ArrayList<>();
        if (template != null) {
            tasks = db.rows("SELECT * FROM \"LifecycleTemplateTask\" WHERE \"templateId\" = :t ORDER BY \"sortOrder\" ASC", Db.params("t", template.get("id")));
        }
        if (tasks.isEmpty()) {
            int i = 1;
            for (String t : List.of("Verify identity and employment records", "Prepare equipment and workspace", "Complete policy acknowledgements", "Schedule manager welcome meeting")) {
                tasks.add(Db.row("title", t, "description", null, "offsetDays", 0, "sortOrder", i++));
            }
        }
        // Re-establish the checks from inside the serializable transaction.
        var current = db.one("SELECT a.\"stage\", a.\"employeeId\", j.\"status\" AS \"js\" FROM \"JobApplication\" a JOIN \"JobOpening\" j ON j.\"id\" = a.\"jobOpeningId\" WHERE a.\"id\" = :id AND a.\"organizationId\" = :org",
                Db.params("id", id, "org", org));
        if (current.isEmpty() || current.get().get("employeeId") != null || !"OFFER".equals(String.valueOf(current.get().get("stage")))) {
            throw ApiException.conflict("This application changed and is no longer an open offer");
        }
        if (!"OPEN".equals(String.valueOf(current.get().get("js")))) throw ApiException.conflict("The candidate cannot be hired into a job that is not open");
        var sub = db.one("SELECT \"employeeLimit\" FROM \"Subscription\" WHERE \"organizationId\" = :org AND \"status\" IN ('TRIALING','ACTIVE') ORDER BY \"createdAt\" DESC LIMIT 1", Db.params("org", org));
        if (sub.isPresent() && sub.get().get("employeeLimit") != null) {
            long seats = db.count("SELECT count(*) FROM \"Employee\" WHERE \"organizationId\" = :org AND \"status\" <> 'OFFBOARDED'", Db.params("org", org));
            if (seats >= ((Number) sub.get().get("employeeLimit")).longValue()) throw ApiException.conflict("The organization has reached its current employee plan limit");
        }
        String jobId = (String) app.get("jobOpeningId");
        int headcount = ((Number) app.get("j_head")).intValue();
        long hiredCount = db.count("SELECT count(*) FROM \"JobApplication\" WHERE \"jobOpeningId\" = :j AND \"stage\" = 'HIRED'", Db.params("j", jobId));
        if (hiredCount >= headcount) throw ApiException.conflict("The job opening has already reached its approved headcount");

        String token = SessionTokens.randomToken(32);
        String activationUrl = Runtime.webOrigin() + "/activate?token=" + token;
        String userId = db.insert("User", Db.row("organizationId", org, "email", email, "status", "INVITED", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        String jobTitle = jobTitleInput != null ? jobTitleInput.trim() : (String) app.get("j_title");
        String employeeId = db.insert("Employee", Db.row("organizationId", org, "userId", userId, "employeeNumber", number, "firstName", app.get("c_first"),
                "lastName", app.get("c_last"), "workEmail", email, "jobTitle", jobTitle, "departmentId", departmentId,
                "managerId", managerId == null || managerId.isEmpty() ? null : managerId, "status", "PREBOARDING", "joinedAt", startDate,
                "createdAt", Db.NOW, "updatedAt", Db.NOW));
        var state = new WorkforceFacts.State(employeeId, org, EmployeeStatus.PREBOARDING, departmentId, (String) department.get("name"), null, null);
        facts.record(state, null, WorkforceHistoryEventType.EMPLOYMENT_START, startDate, "RECRUITMENT_CONVERSION", "employee:" + employeeId + ":start", auth.userId());
        db.insert("RoleAssignment", Db.row("organizationId", org, "userId", userId, "role", "EMPLOYEE", "scope", "SELF", "createdAt", Db.NOW));
        String invitationId = db.insert("Invitation", Db.row("organizationId", org, "email", email, "tokenHash", SessionTokens.sha256Hex(token), "role", "EMPLOYEE",
                "scope", "SELF", "status", "PENDING", "expiresAt", Instant.now().plus(72, ChronoUnit.HOURS), "createdAt", Db.NOW));
        LocalDate startDay = startDate.atZone(ZoneOffset.UTC).toLocalDate();
        String planId = db.insert("LifecyclePlan", Db.row("organizationId", org, "employeeId", employeeId, "templateId", template == null ? null : template.get("id"),
                "type", "ONBOARDING", "status", "IN_PROGRESS", "targetDate", startDay, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        for (var task : tasks) {
            db.insert("LifecycleTask", Db.row("organizationId", org, "planId", planId, "title", task.get("title"), "description", task.get("description"),
                    "status", "TODO", "dueAt", startDay.plusDays(((Number) task.get("offsetDays")).longValue()), "assigneeUserId", auth.userId(),
                    "createdAt", Db.NOW, "updatedAt", Db.NOW));
        }
        int year = startDay.getYear();
        db.update("""
                INSERT INTO "LeaveBalance" ("id","organizationId","employeeId","policyId","year","entitled")
                SELECT replace(gen_random_uuid()::text, '-', ''), p."organizationId", :emp, p."id", :year, p."annualDays"
                FROM "LeavePolicy" p WHERE p."organizationId" = :org AND p."active" = true
                """, Db.params("emp", employeeId, "year", year, "org", org));
        db.update("UPDATE \"JobApplication\" SET \"stage\" = 'HIRED', \"employeeId\" = :e, \"convertedAt\" = now(), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("e", employeeId, "id", id));
        boolean filled = hiredCount + 1 >= headcount;
        Object demandId = app.get("j_demand");
        if (filled) {
            db.update("UPDATE \"JobOpening\" SET \"status\" = 'CLOSED', \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", jobId));
            if (demandId != null) db.update("UPDATE \"RecruitmentDemand\" SET \"status\" = 'FULFILLED', \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", demandId));
        }
        String orgName = db.one("SELECT \"name\" FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", org)).map(m -> (String) m.get("name")).orElse(auth.organizationSlug());
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("firstName", app.get("c_first"));
        payload.put("organizationName", orgName);
        payload.put("organizationSlug", auth.organizationSlug());
        payload.put("invitationId", invitationId);
        payload.put("activationUrl", activationUrl);
        payload.put("expiresInHours", 72);
        outbox.enqueue(org, email, "EMPLOYEE_ACTIVATION", "Welcome to " + orgName + " — activate your CitiSphere account", payload);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("employeeId", employeeId);
        meta.put("planId", planId);
        meta.put("templateId", template == null ? null : template.get("id"));
        audit.record(org, auth.userId(), "CANDIDATE_CONVERTED_TO_EMPLOYEE", "JobApplication", id, meta);
        if (filled) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("hiredCount", hiredCount + 1);
            m.put("approvedHeadcount", headcount);
            m.put("recruitmentDemandId", demandId);
            audit.record(org, auth.userId(), "JOB_OPENING_FILLED", "JobOpening", jobId, m);
            if (demandId != null) audit.record(org, auth.userId(), "RECRUITMENT_DEMAND_FULFILLED", "RecruitmentDemand", (String) demandId, Map.of("jobOpeningId", jobId));
        }
        Map<String, Object> employee = new LinkedHashMap<>(db.byId("Employee", employeeId));
        employee.put("department", Map.of("name", department.get("name")));
        employee.put("team", null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("employee", employee);
        out.put("invitation", db.byId("Invitation", invitationId));
        out.put("plan", db.byId("LifecyclePlan", planId));
        if (!Runtime.isProductionLike()) out.put("activationUrl", activationUrl);
        out.put("delivery", "QUEUED");
        return out;
    }
}
