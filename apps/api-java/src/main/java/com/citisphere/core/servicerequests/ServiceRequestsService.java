package com.citisphere.core.servicerequests;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RequestPriority;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ServiceRequestStatus;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Employee service requests and how HR works through them. */
@Service
public class ServiceRequestsService {


    private final Db db;
    private final AuditWriter audit;

    public ServiceRequestsService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR);
    }

    private static Map<String, Object> user(Map<String, Object> r, String prefix, boolean withTitle) {
        if (r.get(prefix + "id") == null) return null;
        Map<String, Object> employee = null;
        if (r.get(prefix + "first") != null) {
            employee = new LinkedHashMap<>();
            employee.put("firstName", r.get(prefix + "first"));
            employee.put("lastName", r.get(prefix + "last"));
            if (withTitle) employee.put("jobTitle", r.get(prefix + "title"));
        }
        Map<String, Object> u = new LinkedHashMap<>();
        u.put("id", r.get(prefix + "id"));
        u.put("email", r.get(prefix + "email"));
        u.put("employee", employee);
        return u;
    }
    public List<Map<String, Object>> list(AuthContext auth, String scope) {
        boolean all = isHr(auth) && !"mine".equals(scope);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT s.*, ru."id" AS "q_id", ru."email" AS "q_email", re."firstName" AS "q_first", re."lastName" AS "q_last", re."jobTitle" AS "q_title",
                       au."id" AS "a_id", au."email" AS "a_email", ae."firstName" AS "a_first", ae."lastName" AS "a_last"
                FROM "ServiceRequest" s
                LEFT JOIN "User" ru ON ru."id" = s."requesterUserId" LEFT JOIN "Employee" re ON re."userId" = ru."id"
                LEFT JOIN "User" au ON au."id" = s."assigneeUserId" LEFT JOIN "Employee" ae ON ae."userId" = au."id"
                WHERE s."organizationId" = :org""" + (all ? "" : " AND s.\"requesterUserId\" = :u")
                + " ORDER BY s.\"status\" ASC, s.\"createdAt\" DESC", Db.params("org", auth.organizationId(), "u", auth.userId()))) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("q_") && !e.getKey().startsWith("a_")) row.put(e.getKey(), e.getValue());
            row.put("requester", user(r, "q_", true));
            row.put("assignee", user(r, "a_", false));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String category = in.req("category", 80).trim();
        String subject = in.req("subject", 180).trim();
        String description = in.req("description", 4000).trim();
        RequestPriority priority = in.has("priority") && !in.isNull("priority") ? in.enumVal("priority", RequestPriority.class, true) : RequestPriority.NORMAL;
        String org = auth.organizationId();
        String id = db.insert("ServiceRequest", Db.row("organizationId", org, "requesterUserId", auth.userId(), "category", category,
                "subject", subject, "description", description, "priority", priority, "status", "OPEN", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        db.update("""
                INSERT INTO "Notification" ("id","organizationId","userId","title","body","href","status","createdAt")
                SELECT replace(gen_random_uuid()::text, '-', ''), u."organizationId", u."id", 'New employee request', :body, '/workspace/requests', 'UNREAD', now()
                FROM "User" u WHERE u."organizationId" = :org AND u."status" = 'ACTIVE'
                  AND EXISTS (SELECT 1 FROM "RoleAssignment" r WHERE r."userId" = u."id" AND r."role" = 'HR')
                """, Db.params("body", auth.displayName() + " submitted “" + subject + "”.", "org", org));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("category", category);
        meta.put("priority", priority);
        audit.record(org, auth.userId(), "SERVICE_REQUEST_CREATED", "ServiceRequest", id, meta);
        return db.one("SELECT * FROM \"ServiceRequest\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> update(AuthContext auth, String id, JsonNode json) {
        Body in = Body.of(json);
        ServiceRequestStatus status = in.enumVal("status", ServiceRequestStatus.class, true);
        String assigneeUserId = in.str("assigneeUserId");
        String resolution = in.opt("resolutionNote", 3000);
        String org = auth.organizationId();
        var request = db.one("SELECT * FROM \"ServiceRequest\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Service request not found"));
        boolean hr = isHr(auth);
        String current = String.valueOf(request.get("status"));
        if (!hr && !(auth.userId().equals(request.get("requesterUserId")) && current.equals("RESOLVED") && status == ServiceRequestStatus.CLOSED)) {
            throw ApiException.forbidden("Only HR can manage this request");
        }
        String trimmed = resolution == null ? "" : resolution.trim();
        if ((status == ServiceRequestStatus.RESOLVED || status == ServiceRequestStatus.CLOSED) && trimmed.isEmpty() && request.get("resolutionNote") == null) {
            throw ApiException.badRequest("Add a resolution note before resolving or closing the request");
        }
        if (assigneeUserId != null && db.count("SELECT count(*) FROM \"User\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" = 'ACTIVE'",
                Db.params("id", assigneeUserId, "org", org)) == 0) {
            throw ApiException.notFound("Assignee not found");
        }
        Object assignee = request.get("assigneeUserId");
        if (hr) {
            assignee = assigneeUserId != null ? assigneeUserId : assignee != null ? assignee : status == ServiceRequestStatus.IN_PROGRESS ? auth.userId() : null;
        }
        String note = trimmed.isEmpty() ? (String) request.get("resolutionNote") : trimmed;
        boolean setResolved = status == ServiceRequestStatus.RESOLVED;
        boolean clearResolved = status == ServiceRequestStatus.OPEN || status == ServiceRequestStatus.IN_PROGRESS;
        db.update("""
                UPDATE "ServiceRequest" SET "status" = CAST(:s AS "ServiceRequestStatus"), "assigneeUserId" = :a, "resolutionNote" = :n,
                "resolvedAt" = CASE WHEN :set THEN now() WHEN :clear THEN NULL ELSE "resolvedAt" END, "updatedAt" = now() WHERE "id" = :id
                """, Db.params("s", status.name(), "a", assignee, "n", note, "set", setResolved, "clear", clearResolved, "id", id));
        if (!auth.userId().equals(request.get("requesterUserId"))) {
            db.insert("Notification", Db.row("organizationId", org, "userId", request.get("requesterUserId"),
                    "title", "Request " + status.name().toLowerCase().replace('_', ' '),
                    "body", "“" + request.get("subject") + "” was updated by " + auth.displayName() + ".",
                    "href", "/workspace/requests", "status", "UNREAD", "createdAt", Db.NOW));
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("from", current);
        meta.put("to", status);
        audit.recordWithReason(org, auth.userId(), "SERVICE_REQUEST_UPDATED", "ServiceRequest", id, trimmed.isEmpty() ? null : trimmed, meta);
        return db.one("SELECT * FROM \"ServiceRequest\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }
}
