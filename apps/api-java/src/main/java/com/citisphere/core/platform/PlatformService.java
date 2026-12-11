package com.citisphere.core.platform;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Outbox;
import com.citisphere.core.common.Runtime;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.security.SessionTokens;
import com.citisphere.core.workforce.WorkforceFacts;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The operator console (separate bearer token, not a tenant session). */
@Service
public class PlatformService {


    private final Db db;
    private final AuditWriter audit;
    private final Outbox outbox;
    private final WorkforceFacts facts;
    private final ObjectMapper mapper;

    public PlatformService(Db db, AuditWriter audit, Outbox outbox, WorkforceFacts facts, ObjectMapper mapper) {
        this.db = db;
        this.audit = audit;
        this.outbox = outbox;
        this.facts = facts;
        this.mapper = mapper;
    }

    private static String env(String k) {
        String v = System.getenv(k);
        return v == null ? "" : v;
    }

    private static String adminEmail() {
        String e = env("PLATFORM_ADMIN_EMAIL");
        return !e.isEmpty() ? e : (Runtime.isProductionLike() ? "" : "owner@citisphere.local");
    }

    private static String secret() {
        String c = env("PLATFORM_TOKEN_SECRET");
        if (Runtime.isProductionLike() && c.length() < 32) throw new IllegalStateException("PLATFORM_TOKEN_SECRET must contain at least 32 characters");
        return c.isEmpty() ? "citisphere-local-platform-secret-change-me" : c;
    }

    private static boolean safeEqual(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static String sign(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private String authorize(String header) {
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7) : "";
        String[] parts = token.split("\\.");
        if (parts.length != 2 || parts[0].isEmpty() || parts[1].isEmpty() || !safeEqual(parts[1], sign(parts[0]))) {
            throw ApiException.forbidden("Platform administrator access is required");
        }
        try {
            JsonNode c = mapper.readTree(Base64.getUrlDecoder().decode(parts[0]));
            long now = System.currentTimeMillis();
            String expected = adminEmail().trim().toLowerCase();
            if (c.path("exp").asLong(0) <= now || c.path("iat").asLong(0) == 0 || c.path("iat").asLong() > now + 60_000
                    || !"citisphere-platform".equals(c.path("aud").asText()) || c.path("jti").asText("").isEmpty()
                    || expected.isEmpty() || !expected.equals(c.path("sub").asText())) {
                throw new IllegalStateException("invalid");
            }
            return c.path("sub").asText();
        } catch (Exception e) {
            throw ApiException.forbidden("Platform administrator session is invalid or expired");
        }
    }
    public Map<String, Object> login(JsonNode json) {
        Body in = Body.of(json);
        String email = in.email("email", true).trim().toLowerCase();
        String password = in.req("password", 500);
        if (password.length() < 12) throw ApiException.badRequest("password must be longer than or equal to 12 characters");
        String expectedEmail = adminEmail();
        String expectedPassword = !env("PLATFORM_ADMIN_PASSWORD").isEmpty() ? env("PLATFORM_ADMIN_PASSWORD") : (Runtime.isProductionLike() ? "" : "CitiSphereAdmin2026!");
        if (expectedEmail.isEmpty() || expectedPassword.isEmpty() || !safeEqual(email, expectedEmail.toLowerCase()) || !safeEqual(password, expectedPassword)) {
            throw ApiException.unauthorized("Platform administrator credentials are invalid");
        }
        long now = System.currentTimeMillis();
        try {
            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("sub", email);
            claims.put("aud", "citisphere-platform");
            claims.put("iat", now);
            claims.put("exp", now + 2 * 3_600_000L);
            claims.put("jti", SessionTokens.randomToken(16));
            String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(mapper.writeValueAsBytes(claims));
            return Map.of("accessToken", payload + "." + sign(payload), "expiresIn", 7200);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public List<Map<String, Object>> accessRequests(String auth) {
        authorize(auth);
        return db.rows("SELECT * FROM \"AccessRequest\" ORDER BY \"createdAt\" DESC LIMIT 200", Db.params());
    }

    public Map<String, Object> updateAccessRequest(String auth, String id, JsonNode json) {
        authorize(auth);
        String status = Body.of(json).oneOf("status", true, "NEW", "CONTACTED", "CLOSED");
        if (db.update("UPDATE \"AccessRequest\" SET \"status\" = CAST(:s AS \"AccessRequestStatus\"), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("s", status, "id", id)) != 1) {
            throw ApiException.notFound("Access request not found");
        }
        return db.one("SELECT * FROM \"AccessRequest\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    public List<Map<String, Object>> organizations(String auth) {
        authorize(auth);
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        for (var o : db.rows("""
                SELECT o."id",o."name",o."slug",o."status",o."timezone",o."locale",o."currency",o."createdAt",o."updatedAt",o."deletionRequestedAt",o."purgeAfter",
                  (SELECT count(*) FROM "Employee" e WHERE e."organizationId" = o."id") AS "employees",
                  (SELECT count(*) FROM "User" u WHERE u."organizationId" = o."id") AS "users",
                  (SELECT count(*) FROM "Invitation" i WHERE i."organizationId" = o."id" AND i."status" = 'PENDING') AS "invitations"
                FROM "Organization" o ORDER BY o."createdAt" DESC
                """, Db.params())) {
            Map<String, Object> row = new LinkedHashMap<>(o);
            row.put("employees", null);
            row.remove("employees");
            row.remove("users");
            row.remove("invitations");
            row.put("subscriptions", db.rows("""
                    SELECT "plan","status","employeeLimit","currentPeriodStart","currentPeriodEnd" FROM "Subscription"
                    WHERE "organizationId" = :org AND "status" IN ('TRIALING','ACTIVE','PAST_DUE') ORDER BY "createdAt" DESC LIMIT 1
                    """, Db.params("org", o.get("id"))));
            row.put("_count", Db.row("employees", o.get("employees"), "users", o.get("users"), "invitations", o.get("invitations")));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(String auth, JsonNode json) {
        String operator = authorize(auth);
        Body in = Body.of(json);
        String name = in.req("name", 120).trim();
        String slug = in.pattern("slug", "^[a-z0-9]+(?:-[a-z0-9]+)*$", true).trim().toLowerCase();
        if (slug.length() > 80) throw ApiException.badRequest("slug must be shorter than or equal to 80 characters");
        String plan = in.oneOf("plan", true, "TEAM", "STARTER", "PROFESSIONAL", "ENTERPRISE");
        String email = in.email("adminEmail", true).trim().toLowerCase();
        String first = in.req("adminFirstName", 80).trim();
        String last = in.req("adminLastName", 80).trim();
        String title = in.req("adminJobTitle", 120).trim();
        if (db.count("SELECT count(*) FROM \"Organization\" WHERE \"slug\" = :s", Db.params("s", slug)) > 0) throw ApiException.conflict("That company code is already in use");
        String token = SessionTokens.randomToken(32);
        String activationUrl = Runtime.webOrigin() + "/activate?token=" + token;
        Integer limit = switch (plan) { case "TEAM" -> 25; case "STARTER" -> 75; case "PROFESSIONAL" -> 500; default -> null; };
        Instant start = Instant.now();
        Instant end = start.atZone(ZoneOffset.UTC).plusYears(1).toInstant();
        String orgId = db.insert("Organization", Db.row("name", name, "slug", slug, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        String peopleId = db.insert("Department", Db.row("organizationId", orgId, "code", "PEOPLE", "name", "People Operations", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        db.insert("Department", Db.row("organizationId", orgId, "code", "GENERAL", "name", "General", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        String userId = db.insert("User", Db.row("organizationId", orgId, "email", email, "status", "INVITED", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        String employeeId = db.insert("Employee", Db.row("organizationId", orgId, "userId", userId, "employeeNumber", "OWNER-001", "firstName", first, "lastName", last,
                "workEmail", email, "jobTitle", title, "departmentId", peopleId, "status", "PREBOARDING", "joinedAt", start, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        facts.record(new WorkforceFacts.State(employeeId, orgId, EmployeeStatus.PREBOARDING, peopleId, "People Operations", null, null), null,
                WorkforceHistoryEventType.EMPLOYMENT_START, start, "ORGANIZATION_CREATE", "employee:" + employeeId + ":start", null);
        db.insert("RoleAssignment", Db.row("organizationId", orgId, "userId", userId, "role", "EMPLOYEE", "scope", "SELF", "createdAt", Db.NOW));
        db.insert("RoleAssignment", Db.row("organizationId", orgId, "userId", userId, "role", "HR", "scope", "ORGANIZATION", "createdAt", Db.NOW));
        String invitationId = db.insert("Invitation", Db.row("organizationId", orgId, "email", email, "tokenHash", SessionTokens.sha256Hex(token), "role", "HR",
                "scope", "ORGANIZATION", "status", "PENDING", "expiresAt", Instant.now().plus(72, ChronoUnit.HOURS), "createdAt", Db.NOW));
        String subId = db.insert("Subscription", Db.row("organizationId", orgId, "plan", plan, "status", "TRIALING", "employeeLimit", limit,
                "currentPeriodStart", start, "currentPeriodEnd", end, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("firstName", first);
        payload.put("organizationName", name);
        payload.put("organizationSlug", slug);
        payload.put("activationUrl", activationUrl);
        payload.put("expiresInHours", 72);
        outbox.enqueue(orgId, email, "EMPLOYEE_ACTIVATION", "Activate your " + name + " CitiSphere workspace", payload);
        audit.record(orgId, userId, "ORGANIZATION_PROVISIONED", "Organization", orgId, Db.row("plan", plan, "ownerEmail", email, "operatorEmail", operator));
        audit.record(orgId, userId, "INITIAL_ADMIN_PROVISIONED", "User", userId, Db.row("role", "HR", "scope", "ORGANIZATION", "operatorEmail", operator));
        Map<String, Object> invitation = new LinkedHashMap<>(db.one("SELECT * FROM \"Invitation\" WHERE \"id\" = :id", Db.params("id", invitationId)).orElseThrow());
        invitation.remove("tokenHash");
        if (!Runtime.isProductionLike()) invitation.put("activationUrl", activationUrl);
        invitation.put("delivery", "QUEUED");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("organization", db.one("SELECT * FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", orgId)).orElseThrow());
        out.put("employee", db.one("SELECT * FROM \"Employee\" WHERE \"id\" = :id", Db.params("id", employeeId)).orElseThrow());
        out.put("invitation", invitation);
        out.put("subscription", db.one("SELECT * FROM \"Subscription\" WHERE \"id\" = :id", Db.params("id", subId)).orElseThrow());
        return out;
    }

    @Transactional
    public Map<String, Object> update(String auth, String id, JsonNode json) {
        authorize(auth);
        String status = Body.of(json).oneOf("status", true, "ACTIVE", "SUSPENDED");
        int n = db.update("""
                UPDATE "Organization" SET "status" = CAST(:s AS "OrganizationStatus"), "updatedAt" = now(),
                "deletionRequestedAt" = CASE WHEN :a THEN NULL ELSE "deletionRequestedAt" END, "deletionRequestedBy" = CASE WHEN :a THEN NULL ELSE "deletionRequestedBy" END,
                "deletionReason" = CASE WHEN :a THEN NULL ELSE "deletionReason" END, "purgeAfter" = CASE WHEN :a THEN NULL ELSE "purgeAfter" END WHERE "id" = :id
                """, Db.params("s", status, "a", status.equals("ACTIVE"), "id", id));
        if (n == 0) throw ApiException.notFound("Company workspace was not found");
        if (status.equals("SUSPENDED")) db.update("DELETE FROM \"Session\" WHERE \"organizationId\" = :id", Db.params("id", id));
        audit.record(id, null, "ORGANIZATION_" + status, "Organization", id, null);
        return db.one("SELECT * FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> retire(String auth, String id, JsonNode json) {
        String operator = authorize(auth);
        Body in = Body.of(json);
        String confirmation = in.pattern("confirmation", "^[a-z0-9]+(?:-[a-z0-9]+)*$", true);
        String reason = in.req("reason", 500).trim();
        if (reason.length() < 10) throw ApiException.badRequest("reason must be longer than or equal to 10 characters");
        var org = db.one("SELECT * FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow(() -> ApiException.conflict("Company workspace was not found"));
        if (!confirmation.trim().toLowerCase().equals(org.get("slug"))) throw ApiException.conflict("Company code confirmation does not match");
        Instant requested = Instant.now();
        Instant purgeAfter = requested.plus(30, ChronoUnit.DAYS);
        db.update("""
                UPDATE "Organization" SET "status" = 'SUSPENDED', "deletionRequestedAt" = :r, "deletionRequestedBy" = :by, "deletionReason" = :why, "purgeAfter" = :p, "updatedAt" = now() WHERE "id" = :id
                """, Db.params("r", java.sql.Timestamp.from(requested), "by", operator, "why", reason, "p", java.sql.Timestamp.from(purgeAfter), "id", id));
        db.update("DELETE FROM \"Session\" WHERE \"organizationId\" = :id", Db.params("id", id));
        audit.recordWithReason(id, null, "ORGANIZATION_DELETION_SCHEDULED", "Organization", id, reason, Db.row("requestedBy", operator, "purgeAfter", purgeAfter.toString()));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("organization", db.one("SELECT * FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
        out.put("deletionScheduled", true);
        out.put("purgeAfter", purgeAfter);
        return out;
    }
}
