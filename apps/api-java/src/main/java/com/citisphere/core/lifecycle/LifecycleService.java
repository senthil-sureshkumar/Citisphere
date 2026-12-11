package com.citisphere.core.lifecycle;

import com.citisphere.core.access.Access;
import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.OrgTime;
import com.citisphere.core.common.Rows;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.workforce.WorkforceFacts;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Lifecycle: rules and queries. */
@Service
public class LifecycleService {

    private final Db db;
    private final AuditWriter audit;
    private final IndependentDecision independent;
    private final WorkforceFacts facts;
    private final ObjectMapper mapper;
    private final OrgTime orgTime;

    public LifecycleService(Db db, AuditWriter audit, IndependentDecision independent, WorkforceFacts facts, ObjectMapper mapper, OrgTime orgTime) {
        this.db = db;
        this.audit = audit;
        this.independent = independent;
        this.facts = facts;
        this.mapper = mapper;
        this.orgTime = orgTime;
    }

    /* ---------------- lifecycle ---------------- */

    private List<Map<String, Object>> planTasks(List<Object> planIds) {
        return db.rows("""
                SELECT t.*, u."id" AS "a_id", u."email" AS "a_email", e."firstName" AS "a_first", e."lastName" AS "a_last"
                FROM "LifecycleTask" t LEFT JOIN "User" u ON u."id" = t."assigneeUserId" LEFT JOIN "Employee" e ON e."userId" = u."id"
                WHERE t."planId" IN (:ids) ORDER BY t."dueAt" ASC
                """, Db.params("ids", planIds));
    }

    private Map<String, Object> templateView(String id) {
        Map<String, Object> m = new LinkedHashMap<>(db.byId("LifecycleTemplate", id));
        m.put("tasks", db.rows("SELECT * FROM \"LifecycleTemplateTask\" WHERE \"templateId\" = :id ORDER BY \"sortOrder\" ASC", Db.params("id", id)));
        m.put("_count", Map.of("plans", db.count("SELECT count(*) FROM \"LifecyclePlan\" WHERE \"templateId\" = :id", Db.params("id", id))));
        return m;
    }

    public List<Map<String, Object>> plans(AuthContext auth) {
        boolean isHr = Access.isOrganizationHr(auth);
        List<Map<String, Object>> rows = db.rows("""
                SELECT p.*, tp."name" AS "x_tname", e."firstName" AS "x_first", e."lastName" AS "x_last", e."jobTitle" AS "x_title"
                FROM "LifecyclePlan" p LEFT JOIN "LifecycleTemplate" tp ON tp."id" = p."templateId" JOIN "Employee" e ON e."id" = p."employeeId"
                WHERE p."organizationId" = :org""" + (isHr ? "" : " AND ((p.\"employeeId\" = :emp AND p.\"type\" = 'ONBOARDING') OR EXISTS (SELECT 1 FROM \"LifecycleTask\" t WHERE t.\"planId\" = p.\"id\" AND t.\"assigneeUserId\" = :user))")
                + " ORDER BY p.\"targetDate\" ASC", Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "user", auth.userId()));
        List<Object> ids = new ArrayList<>();
        for (var r : rows) ids.add(r.get("id"));
        Map<Object, List<Map<String, Object>>> tasks = new LinkedHashMap<>();
        if (!ids.isEmpty()) {
            for (var t : planTasks(ids)) {
                Map<String, Object> m = Rows.strip(t, "a_");
                m.put("assignee", t.get("a_id") == null ? null : Db.row("id", t.get("a_id"), "email", t.get("a_email"),
                        "employee", t.get("a_first") == null ? null : Db.row("firstName", t.get("a_first"), "lastName", t.get("a_last"))));
                tasks.computeIfAbsent(t.get("planId"), k -> new ArrayList<>()).add(m);
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            Map<String, Object> m = Rows.strip(r, "x_");
            m.put("template", r.get("templateId") == null ? null : Db.row("id", r.get("templateId"), "name", r.get("x_tname")));
            m.put("employee", Db.row("id", r.get("employeeId"), "firstName", r.get("x_first"), "lastName", r.get("x_last"), "jobTitle", r.get("x_title")));
            m.put("tasks", tasks.getOrDefault(r.get("id"), List.of()));
            out.add(m);
        }
        return out;
    }

    public List<Map<String, Object>> templates() {
        AuthContext auth = Access.currentHr();
        List<Map<String, Object>> out = new ArrayList<>();
        for (var t : db.rows("SELECT \"id\" FROM \"LifecycleTemplate\" WHERE \"organizationId\" = :org ORDER BY \"active\" DESC, \"name\" ASC", Db.params("org", auth.organizationId()))) {
            out.add(templateView((String) t.get("id")));
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createTemplate(JsonNode json) {
        AuthContext auth = Access.currentHr();
        Body in = Body.of(json);
        String code = in.pattern("code", "^[A-Za-z0-9_-]{2,30}$", true).trim().toUpperCase();
        String name = in.req("name", 120).trim();
        String type = in.oneOf("type", true, "ONBOARDING", "OFFBOARDING");
        JsonNode tasks = in.raw("tasks");
        if (tasks == null || !tasks.isArray() || tasks.size() < 1 || tasks.size() > 30) throw ApiException.badRequest("tasks must contain between 1 and 30 items");
        if (db.count("SELECT count(*) FROM \"LifecycleTemplate\" WHERE \"organizationId\" = :org AND \"code\" = :c", Db.params("org", auth.organizationId(), "c", code)) > 0) {
            throw ApiException.badRequest("A lifecycle template with this code already exists");
        }
        String id = db.insert("LifecycleTemplate", Db.row("organizationId", auth.organizationId(), "code", code, "name", name, "type", type, "active", true, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        int index = 1;
        for (JsonNode t : tasks) {
            Body tb = Body.of(t);
            Integer offset = t.has("offsetDays") ? tb.integer("offsetDays") : Integer.valueOf(0);
            if (offset == null || offset < -90 || offset > 365) throw ApiException.badRequest("offsetDays must be between -90 and 365");
            String description = tb.opt("description", 500);
            db.insert("LifecycleTemplateTask", Db.row("organizationId", auth.organizationId(), "templateId", id, "title", tb.req("title", 160).trim(),
                    "description", description == null || description.isBlank() ? null : description.trim(), "offsetDays", offset, "sortOrder", index++, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        }
        audit.record(auth.organizationId(), auth.userId(), "LIFECYCLE_TEMPLATE_CREATED", "LifecycleTemplate", id, Db.row("code", code, "type", type, "tasks", tasks.size()));
        return templateView(id);
    }

    @Transactional
    public Map<String, Object> updateTemplate(String id, JsonNode json) {
        AuthContext auth = Access.currentHr();
        Body in = Body.of(json);
        String name = in.optNonEmpty("name", 120);
        Boolean active = in.bool("active");
        if (db.count("SELECT count(*) FROM \"LifecycleTemplate\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) throw ApiException.notFound("Lifecycle template not found");
        db.update("UPDATE \"LifecycleTemplate\" SET \"name\" = COALESCE(:n, \"name\"), \"active\" = COALESCE(:a, \"active\"), \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("n", name == null ? null : name.trim(), "a", active, "id", id));
        var view = templateView(id);
        audit.record(auth.organizationId(), auth.userId(), "LIFECYCLE_TEMPLATE_UPDATED", "LifecycleTemplate", id, Map.of("active", view.get("active")));
        return view;
    }

    @Transactional
    public Map<String, Object> deleteTemplate(String id) {
        AuthContext auth = Access.currentHr();
        if (db.count("SELECT count(*) FROM \"LifecycleTemplate\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) throw ApiException.notFound("Lifecycle template not found");
        if (db.count("SELECT count(*) FROM \"LifecyclePlan\" WHERE \"templateId\" = :id", Db.params("id", id)) > 0) throw ApiException.badRequest("Templates already used by lifecycle plans must be deactivated instead");
        db.update("DELETE FROM \"LifecycleTemplate\" WHERE \"id\" = :id", Db.params("id", id));
        audit.record(auth.organizationId(), auth.userId(), "LIFECYCLE_TEMPLATE_DELETED", "LifecycleTemplate", id, null);
        return Map.of("deleted", true);
    }

    @Transactional
    public Map<String, Object> createPlan(JsonNode json) {
        AuthContext auth = Access.currentHr();
        Body in = Body.of(json);
        String employeeId = in.req("employeeId", 200);
        String type = in.oneOf("type", true, "ONBOARDING", "OFFBOARDING");
        LocalDate target = in.localDate("targetDate", true);
        String templateId = in.str("templateId");
        String org = auth.organizationId();
        var employee = db.one("SELECT * FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", employeeId, "org", org)).orElseThrow(() -> ApiException.notFound("Employee not found"));
        Map<String, Object> template;
        if (templateId != null && !templateId.isEmpty()) {
            template = db.one("SELECT * FROM \"LifecycleTemplate\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"type\" = CAST(:t AS \"LifecycleType\") AND \"active\" = true",
                    Db.params("id", templateId, "org", org, "t", type)).orElseThrow(() -> ApiException.notFound("Active lifecycle template not found"));
        } else {
            template = db.one("SELECT * FROM \"LifecycleTemplate\" WHERE \"organizationId\" = :org AND \"type\" = CAST(:t AS \"LifecycleType\") AND \"active\" = true ORDER BY \"createdAt\" ASC LIMIT 1",
                    Db.params("org", org, "t", type)).orElse(null);
        }
        List<Map<String, Object>> defs = template == null ? new ArrayList<>()
                : db.rows("SELECT * FROM \"LifecycleTemplateTask\" WHERE \"templateId\" = :t ORDER BY \"sortOrder\" ASC", Db.params("t", template.get("id")));
        if (defs.isEmpty()) {
            List<String> fallback = type.equals("ONBOARDING")
                    ? List.of("Verify identity and employment records", "Prepare equipment and workspace", "Complete policy acknowledgements", "Schedule manager welcome meeting")
                    : List.of("Confirm final working date", "Transfer responsibilities and access", "Complete exit interview", "Recover equipment and close access");
            for (String t : fallback) defs.add(Db.row("title", t, "description", null, "offsetDays", 0));
        }
        String planId = db.insert("LifecyclePlan", Db.row("organizationId", org, "employeeId", employeeId, "templateId", template == null ? null : template.get("id"),
                "type", type, "status", "IN_PROGRESS", "targetDate", target, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        for (var d : defs) {
            db.insert("LifecycleTask", Db.row("organizationId", org, "planId", planId, "title", d.get("title"), "description", d.get("description"), "status", "TODO",
                    "dueAt", target.plusDays(((Number) d.get("offsetDays")).longValue()), "assigneeUserId", auth.userId(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
        }
        audit.record(org, auth.userId(), type + "_PLAN_CREATED", "LifecyclePlan", planId, Map.of("employeeId", employeeId));
        Map<String, Object> out = new LinkedHashMap<>(db.byId("LifecyclePlan", planId));
        out.put("employee", employee);
        out.put("template", template);
        out.put("tasks", db.rows("SELECT * FROM \"LifecycleTask\" WHERE \"planId\" = :p", Db.params("p", planId)));
        return out;
    }

    @Transactional
    public Map<String, Object> cancelPlan(String id) {
        AuthContext auth = Access.currentHr();
        var plan = db.one("SELECT * FROM \"LifecyclePlan\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Lifecycle plan not found"));
        String status = String.valueOf(plan.get("status"));
        if (status.equals("COMPLETE") || status.equals("CANCELED")) throw ApiException.badRequest("A " + status.toLowerCase() + " lifecycle plan cannot be cancelled");
        db.update("UPDATE \"LifecyclePlan\" SET \"status\" = 'CANCELED', \"completedAt\" = now(), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", id));
        db.update("UPDATE \"LifecycleTask\" SET \"status\" = 'BLOCKED', \"updatedAt\" = now() WHERE \"planId\" = :id AND \"status\" <> 'COMPLETE'", Db.params("id", id));
        audit.record(auth.organizationId(), auth.userId(), plan.get("type") + "_PLAN_CANCELED", "LifecyclePlan", id, null);
        return db.byId("LifecyclePlan", id);
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> updateTask(AuthContext auth, String id, JsonNode json) {
        String status = Body.of(json).oneOf("status", true, "TODO", "IN_PROGRESS", "COMPLETE", "BLOCKED");
        String org = auth.organizationId();
        var task = db.one("""
                SELECT t.*, p."status" AS "p_status", p."type" AS "p_type", p."targetDate" AS "p_target", p."employeeId" AS "p_employee"
                FROM "LifecycleTask" t JOIN "LifecyclePlan" p ON p."id" = t."planId" WHERE t."id" = :id AND t."organizationId" = :org
                """, Db.params("id", id, "org", org)).orElseThrow(() -> ApiException.notFound("Lifecycle task not found"));
        if (!Access.isOrganizationHr(auth) && !auth.userId().equals(task.get("assigneeUserId"))) throw ApiException.forbidden("This task is not assigned to you");
        String planStatus = String.valueOf(task.get("p_status"));
        String planType = String.valueOf(task.get("p_type"));
        String planId = (String) task.get("planId");
        if (planStatus.equals("CANCELED")) throw ApiException.badRequest("Tasks in a cancelled lifecycle plan cannot be changed");
        if (planStatus.equals("COMPLETE")) {
            if (String.valueOf(task.get("status")).equals("COMPLETE") && status.equals("COMPLETE")) return Rows.strip(Rows.strip(task, "p_"), "p_");
            throw ApiException.badRequest("Tasks in a completed lifecycle plan cannot be changed");
        }
        db.update("UPDATE \"LifecycleTask\" SET \"status\" = CAST(:s AS \"TaskStatus\"), \"completedAt\" = CASE WHEN :c THEN now() ELSE NULL END, \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("s", status, "c", status.equals("COMPLETE"), "id", id));
        long remaining = db.count("SELECT count(*) FROM \"LifecycleTask\" WHERE \"planId\" = :p AND \"status\" <> 'COMPLETE'", Db.params("p", planId));
        if (remaining == 0) {
            Instant completedAt = Instant.now();
            LocalDate orgDate = orgTime.workDate(org, completedAt);
            LocalDate target = ((Instant) task.get("p_target")).atZone(ZoneOffset.UTC).toLocalDate();
            if (target.isAfter(orgDate)) throw ApiException.badRequest("Final " + planType.toLowerCase() + " completion is available on the effective date");
            db.update("UPDATE \"LifecyclePlan\" SET \"status\" = 'COMPLETE', \"completedAt\" = :c, \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("c", completedAt, "id", planId));
            var emp = db.one("""
                    SELECT e.*, d."name" AS "x_dept", t."name" AS "x_team" FROM "Employee" e LEFT JOIN "Department" d ON d."id" = e."departmentId" LEFT JOIN "Team" t ON t."id" = e."teamId"
                    WHERE e."id" = :id AND e."organizationId" = :org
                    """, Db.params("id", task.get("p_employee"), "org", org)).orElseThrow(() -> ApiException.notFound("Lifecycle employee not found"));
            EmployeeStatus current = EmployeeStatus.valueOf(String.valueOf(emp.get("status")));
            EmployeeStatus next = planType.equals("ONBOARDING") ? EmployeeStatus.ACTIVE : EmployeeStatus.OFFBOARDED;
            boolean transitions = planType.equals("OFFBOARDING") || current == EmployeeStatus.PREBOARDING;
            String userId = (String) emp.get("userId");
            if (next == EmployeeStatus.OFFBOARDED && current != EmployeeStatus.OFFBOARDED && userId != null) independent.assertHrContinuity(org, userId);
            if (transitions && current != next) {
                db.update("UPDATE \"Employee\" SET \"status\" = CAST(:s AS \"EmployeeStatus\"), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("s", next.name(), "id", emp.get("id")));
                Map<String, Object> before = Db.row("status", current.name(), "departmentId", emp.get("departmentId"), "teamId", emp.get("teamId"));
                Map<String, Object> after = Db.row("status", next.name(), "departmentId", emp.get("departmentId"), "teamId", emp.get("teamId"));
                String changeId = db.insert("EmployeeChange", Db.row("organizationId", org, "employeeId", emp.get("id"), "actorUserId", auth.userId(), "changeType", "STATUS",
                        "reason", (planType.equals("ONBOARDING") ? "Onboarding" : "Offboarding") + " lifecycle completed", "before", mapper.valueToTree(before),
                        "after", mapper.valueToTree(after), "effectiveAt", completedAt, "createdAt", Db.NOW));
                WorkforceFacts.State now = new WorkforceFacts.State((String) emp.get("id"), org, next, (String) emp.get("departmentId"), (String) emp.get("x_dept"), (String) emp.get("teamId"), (String) emp.get("x_team"));
                WorkforceFacts.State prev = new WorkforceFacts.State((String) emp.get("id"), org, current, (String) emp.get("departmentId"), (String) emp.get("x_dept"), (String) emp.get("teamId"), (String) emp.get("x_team"));
                facts.record(now, prev, next == EmployeeStatus.OFFBOARDED ? WorkforceHistoryEventType.EMPLOYMENT_END : WorkforceHistoryEventType.STATUS_CHANGE, completedAt,
                        "LIFECYCLE_COMPLETION", "employee-change:" + changeId, auth.userId());
            }
            if (planType.equals("OFFBOARDING") && userId != null) {
                db.update("UPDATE \"User\" SET \"status\" = 'SUSPENDED', \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", userId));
                int revoked = db.update("DELETE FROM \"Session\" WHERE \"userId\" = :id", Db.params("id", userId));
                db.update("UPDATE \"PasswordResetToken\" SET \"usedAt\" = now() WHERE \"userId\" = :id AND \"usedAt\" IS NULL", Db.params("id", userId));
                db.update("UPDATE \"MfaChallenge\" SET \"usedAt\" = now() WHERE \"userId\" = :id AND \"usedAt\" IS NULL", Db.params("id", userId));
                audit.record(org, auth.userId(), "OFFBOARDING_ACCESS_REVOKED", "User", userId, Db.row("employeeId", emp.get("id"), "lifecyclePlanId", planId, "sessionsRevoked", revoked));
            }
        } else if (!planStatus.equals("IN_PROGRESS")) {
            db.update("UPDATE \"LifecyclePlan\" SET \"status\" = 'IN_PROGRESS', \"completedAt\" = NULL, \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", planId));
        }
        audit.record(org, auth.userId(), "LIFECYCLE_TASK_UPDATED", "LifecycleTask", id, Map.of("status", status));
        return db.byId("LifecycleTask", id);
    }
}
