package com.citisphere.core.profile;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.citisphere.core.storage.StorageService;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Profile: rules and queries. */
@Service
public class ProfileService {

    private static final Pattern FILE_NAME = Pattern.compile("^[^\\\\/\\x00-\\x1f\\x7f]+$");
    private final Db db;
    private final AuditWriter audit;
    private final StorageService storage;

    public ProfileService(Db db, AuditWriter audit, StorageService storage) {
        this.db = db;
        this.audit = audit;
        this.storage = storage;
    }

    private static Map<String, Object> event(String id, String type, String title, String description, Object status, Object at, String href) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("type", type);
        m.put("title", title);
        m.put("description", description);
        m.put("status", status);
        m.put("occurredAt", at);
        m.put("href", href);
        return m;
    }

    /* ---------------- profile photo ---------------- */

    private ResponseEntity<byte[]> photoResponse(AuthContext auth, String employeeId) {
        if (!employeeId.equals(auth.employeeId()) && !Access.isOrganizationHr(auth)) {
            throw ApiException.forbidden("Profile photos are limited to the employee and organization HR");
        }
        var photo = db.one("SELECT * FROM \"EmployeeProfilePhoto\" WHERE \"organizationId\" = :org AND \"employeeId\" = :e", Db.params("org", auth.organizationId(), "e", employeeId))
                .orElseThrow(() -> ApiException.notFound("Profile photo not found"));
        byte[] content = storage.read((String) photo.get("storageKey"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, (String) photo.get("contentType")).header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store").header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox").body(content);
    }
    public Map<String, Object> profile(AuthContext auth) {
        var e = db.one("""
                SELECT e.*, to_jsonb(o.*) AS "x_organization", to_jsonb(d.*) AS "x_department", to_jsonb(t.*) AS "x_team", to_jsonb(l.*) AS "x_location",
                  m."id" AS "m_id", m."firstName" AS "m_first", m."lastName" AS "m_last", m."workEmail" AS "m_email",
                  p."id" AS "p_id", p."contentType" AS "p_type", p."sizeBytes" AS "p_size", p."updatedAt" AS "p_updated"
                FROM "Employee" e JOIN "Organization" o ON o."id" = e."organizationId" LEFT JOIN "Department" d ON d."id" = e."departmentId"
                LEFT JOIN "Team" t ON t."id" = e."teamId" LEFT JOIN "Location" l ON l."id" = e."locationId" LEFT JOIN "Employee" m ON m."id" = e."managerId"
                LEFT JOIN "EmployeeProfilePhoto" p ON p."employeeId" = e."id" WHERE e."id" = :id AND e."organizationId" = :org
                """, Db.params("id", auth.employeeId(), "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Employee not found"));
        Map<String, Object> out = new LinkedHashMap<>();
        for (var en : e.entrySet()) {
            String k = en.getKey();
            if (!k.startsWith("x_") && !k.startsWith("m_") && !k.startsWith("p_")) out.put(k, en.getValue());
        }
        JsonNode org = (JsonNode) e.get("x_organization");
        out.put("organization", Db.row("id", org.path("id").asText(), "name", org.path("name").asText()));
        out.put("department", e.get("x_department"));
        out.put("team", e.get("x_team"));
        out.put("location", e.get("x_location"));
        out.put("manager", e.get("m_id") == null ? null : Db.row("id", e.get("m_id"), "firstName", e.get("m_first"), "lastName", e.get("m_last"), "workEmail", e.get("m_email")));
        out.put("profilePhoto", e.get("p_id") == null ? null : Db.row("id", e.get("p_id"), "contentType", e.get("p_type"), "sizeBytes", e.get("p_size"), "updatedAt", e.get("p_updated")));
        return out;
    }

    public List<Map<String, Object>> personalActivity(AuthContext auth) {
        var p = Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "user", auth.userId());
        List<Map<String, Object>> events = new ArrayList<>();
        for (var e : db.rows("SELECT \"id\",\"checkInAt\",\"checkOutAt\",\"status\" FROM \"AttendanceEntry\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp ORDER BY \"checkInAt\" DESC LIMIT 20", p)) {
            events.add(event("attendance-in-" + e.get("id"), "ATTENDANCE", "Checked in", "Your attendance entry was recorded.", e.get("status"), e.get("checkInAt"), "Attendance"));
            if (e.get("checkOutAt") != null) events.add(event("attendance-out-" + e.get("id"), "ATTENDANCE", "Checked out", "Your workday was completed.", e.get("status"), e.get("checkOutAt"), "Attendance"));
        }
        for (var r : db.rows("""
                SELECT r."id", r."status", r."createdAt", r."decidedAt", p."name" AS "policy" FROM "LeaveRequest" r JOIN "LeavePolicy" p ON p."id" = r."policyId"
                WHERE r."organizationId" = :org AND r."employeeId" = :emp ORDER BY r."createdAt" DESC LIMIT 20
                """, p)) {
            String status = String.valueOf(r.get("status"));
            events.add(event("leave-request-" + r.get("id"), "LEAVE", r.get("policy") + " requested", "Your leave request was submitted for review.", status, r.get("createdAt"), "Leave"));
            if (r.get("decidedAt") != null) {
                events.add(event("leave-decision-" + r.get("id"), "LEAVE", "Leave " + status.toLowerCase(), "A decision was recorded for your " + r.get("policy") + " request.", status, r.get("decidedAt"), "Leave"));
            }
        }
        for (var g : db.rows("SELECT \"id\",\"title\",\"progress\",\"status\",\"updatedAt\" FROM \"PerformanceGoal\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp ORDER BY \"updatedAt\" DESC LIMIT 20", p)) {
            events.add(event("goal-" + g.get("id"), "GOAL", (String) g.get("title"), "Goal progress is " + g.get("progress") + "%.", g.get("status"), g.get("updatedAt"), "Goals & Performance"));
        }
        for (var d : db.rows("SELECT \"id\",\"title\",\"category\",\"createdAt\" FROM \"EmployeeDocument\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp ORDER BY \"createdAt\" DESC LIMIT 20", p)) {
            events.add(event("document-" + d.get("id"), "DOCUMENT", (String) d.get("title"), String.valueOf(d.get("category")).toLowerCase().replace('_', ' ') + " document uploaded.", "ADDED", d.get("createdAt"), "Payroll & Documents"));
        }
        for (var s : db.rows("SELECT \"id\",\"subject\",\"status\",\"updatedAt\" FROM \"ServiceRequest\" WHERE \"organizationId\" = :org AND \"requesterUserId\" = :user ORDER BY \"updatedAt\" DESC LIMIT 20", p)) {
            events.add(event("service-" + s.get("id"), "REQUEST", (String) s.get("subject"), "Your People Operations request was updated.", s.get("status"), s.get("updatedAt"), "Requests & Activity"));
        }
        Map<String, String> labels = Map.of("LOGIN", "Signed in", "EMAIL_VERIFIED", "Email verified", "PASSWORD_CHANGED", "Password changed",
                "MFA_ENABLED", "Two-step verification enabled", "MFA_DISABLED", "Two-step verification disabled", "EMPLOYEE_DOCUMENT_DELETED", "Document deleted",
                "EMPLOYEE_PROFILE_PHOTO_ADDED", "Profile photo added", "EMPLOYEE_PROFILE_PHOTO_REPLACED", "Profile photo replaced", "EMPLOYEE_PROFILE_PHOTO_DELETED", "Profile photo deleted");
        for (var a : db.rows("""
                SELECT "id","action","createdAt" FROM "AuditLog" WHERE "organizationId" = :org AND "actorUserId" = :user AND "action" IN (:actions)
                ORDER BY "createdAt" DESC LIMIT 20
                """, Db.params("org", auth.organizationId(), "user", auth.userId(), "actions", new ArrayList<>(labels.keySet())))) {
            String action = (String) a.get("action");
            events.add(event("account-" + a.get("id"), "ACCOUNT", labels.getOrDefault(action, "Account activity"),
                    "A security or personal-record action was completed on your account.", "COMPLETED", a.get("createdAt"),
                    action.startsWith("EMPLOYEE_DOCUMENT") ? "Payroll & Documents" : "My Profile"));
        }
        events.sort(Comparator.comparing((Map<String, Object> m) -> (Instant) m.get("occurredAt")).reversed());
        return events.size() > 60 ? new ArrayList<>(events.subList(0, 60)) : events;
    }

    public ResponseEntity<byte[]> myPhoto(AuthContext auth) {
        return photoResponse(auth, auth.employeeId());
    }

    public ResponseEntity<byte[]> photo(String employeeId) {
        return photoResponse(CurrentUser.require(), employeeId);
    }

    @Transactional
    public Map<String, Object> updatePhoto(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String fileName = in.req("fileName", 180).trim();
        if (!FILE_NAME.matcher(in.req("fileName", 180)).matches()) throw ApiException.badRequest("fileName is not valid");
        String contentType = in.pattern("contentType", "^image/(png|jpeg)$", true).toLowerCase();
        String b64 = in.req("contentBase64", 6_700_000);
        byte[] content;
        try {
            content = Base64.getDecoder().decode(b64);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("contentBase64 must be base64 encoded");
        }
        if (content.length == 0 || content.length > 5_000_000) throw ApiException.badRequest("Profile photo must contain between 1 byte and 5 MB");
        String org = auth.organizationId();
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", auth.employeeId(), "org", org)) == 0) throw ApiException.notFound("Employee not found");
        var existing = db.one("SELECT * FROM \"EmployeeProfilePhoto\" WHERE \"employeeId\" = :e", Db.params("e", auth.employeeId()));
        StorageService.Saved stored = storage.save(org, auth.employeeId(), content, contentType);
        String id;
        try {
            if (existing.isPresent()) {
                id = (String) existing.get().get("id");
                db.update("UPDATE \"EmployeeProfilePhoto\" SET \"fileName\" = :f, \"storageKey\" = :k, \"contentType\" = :c, \"sizeBytes\" = :s, \"updatedAt\" = now() WHERE \"id\" = :id",
                        Db.params("f", fileName, "k", stored.key(), "c", contentType, "s", (int) stored.sizeBytes(), "id", id));
            } else {
                id = db.insert("EmployeeProfilePhoto", Db.row("organizationId", org, "employeeId", auth.employeeId(), "fileName", fileName, "storageKey", stored.key(),
                        "contentType", contentType, "sizeBytes", (int) stored.sizeBytes(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
            }
            audit.record(org, auth.userId(), existing.isPresent() ? "EMPLOYEE_PROFILE_PHOTO_REPLACED" : "EMPLOYEE_PROFILE_PHOTO_ADDED", "EmployeeProfilePhoto", id,
                    Db.row("employeeId", auth.employeeId(), "contentType", contentType, "sizeBytes", stored.sizeBytes()));
        } catch (RuntimeException e) {
            storage.remove(stored.key());
            throw e;
        }
        if (existing.isPresent() && !stored.key().equals(existing.get().get("storageKey"))) {
            try { storage.remove((String) existing.get().get("storageKey")); } catch (RuntimeException ignored) { /* best effort */ }
        }
        var p = db.byId("EmployeeProfilePhoto", id);
        return Db.row("id", id, "contentType", p.get("contentType"), "sizeBytes", p.get("sizeBytes"), "updatedAt", p.get("updatedAt"));
    }

    @Transactional
    public Map<String, Object> deletePhoto(AuthContext auth) {
        var photo = db.one("SELECT * FROM \"EmployeeProfilePhoto\" WHERE \"organizationId\" = :org AND \"employeeId\" = :e", Db.params("org", auth.organizationId(), "e", auth.employeeId()))
                .orElseThrow(() -> ApiException.notFound("Profile photo not found"));
        db.update("DELETE FROM \"EmployeeProfilePhoto\" WHERE \"id\" = :id", Db.params("id", photo.get("id")));
        audit.record(auth.organizationId(), auth.userId(), "EMPLOYEE_PROFILE_PHOTO_DELETED", "EmployeeProfilePhoto", (String) photo.get("id"), Map.of("employeeId", auth.employeeId()));
        try { storage.remove((String) photo.get("storageKey")); } catch (RuntimeException ignored) { /* best effort */ }
        return Map.of("deleted", true);
    }
}
