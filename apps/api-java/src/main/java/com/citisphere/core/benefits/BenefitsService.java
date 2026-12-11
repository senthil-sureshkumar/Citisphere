package com.citisphere.core.benefits;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Benefit plans and employee enrollment. */
@Service
public class BenefitsService {


    private final Db db;
    private final AuditWriter audit;

    public BenefitsService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
    }

    private static void ensureHr(AuthContext a) {
        if (!isHr(a)) throw ApiException.forbidden("Organization HR access is required");
    }

    private static BigDecimal contribution(Body in, String key) {
        BigDecimal v = in.has(key) && !in.isNull(key) ? in.decimal(key) : BigDecimal.ZERO;
        if (v.signum() < 0 || v.compareTo(new BigDecimal("100000000")) > 0) throw ApiException.badRequest(key + " must be between 0 and 100000000");
        return v;
    }
    public List<Map<String, Object>> list(AuthContext auth) {
        boolean hr = isHr(auth);
        var p = Db.params("org", auth.organizationId(), "emp", auth.employeeId());
        Map<String, List<Map<String, Object>>> enrollments = new HashMap<>();
        Map<String, Long> totals = new HashMap<>();
        for (var r : db.rows("""
                SELECT n.*, e."firstName" AS "e_firstName", e."lastName" AS "e_lastName" FROM "BenefitEnrollment" n
                JOIN "Employee" e ON e."id" = n."employeeId" WHERE n."organizationId" = :org""" + (hr ? "" : " AND n.\"employeeId\" = :emp"), p)) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("e_")) row.put(e.getKey(), e.getValue());
            row.put("employee", Map.of("id", r.get("employeeId"), "firstName", r.get("e_firstName"), "lastName", r.get("e_lastName")));
            enrollments.computeIfAbsent((String) r.get("planId"), k -> new ArrayList<>()).add(row);
        }
        for (var r : db.rows("SELECT \"planId\", count(*) AS \"n\" FROM \"BenefitEnrollment\" WHERE \"organizationId\" = :org GROUP BY \"planId\"", p)) {
            totals.put((String) r.get("planId"), ((Number) r.get("n")).longValue());
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var plan : db.rows("SELECT * FROM \"BenefitPlan\" WHERE \"organizationId\" = :org" + (hr ? "" : " AND \"active\" = true")
                + " ORDER BY \"active\" DESC, \"name\" ASC", p)) {
            Map<String, Object> row = new LinkedHashMap<>(plan);
            String id = (String) plan.get("id");
            row.put("enrollments", enrollments.getOrDefault(id, List.of()));
            row.put("_count", Map.of("enrollments", totals.getOrDefault(id, 0L)));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        Access.requireRole(auth, RoleCode.HR);
        ensureHr(auth);
        Body in = Body.of(json);
        String code = in.req("code", 40).trim().toUpperCase();
        String name = in.req("name", 160).trim();
        String description = in.req("description", 2000).trim();
        String provider = in.req("provider", 160).trim();
        BigDecimal employee = contribution(in, "employeeContribution");
        BigDecimal employer = contribution(in, "employerContribution");
        if (db.count("SELECT count(*) FROM \"BenefitPlan\" WHERE \"organizationId\" = :org AND \"code\" = :c", Db.params("org", auth.organizationId(), "c", code)) > 0) {
            throw ApiException.conflict("A benefit plan with this code already exists");
        }
        String id = db.insert("BenefitPlan", Db.row("organizationId", auth.organizationId(), "code", code, "name", name, "description", description,
                "provider", provider, "employeeContribution", employee, "employerContribution", employer, "active", true,
                "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "BENEFIT_PLAN_CREATED", "BenefitPlan", id, null);
        return db.one("SELECT * FROM \"BenefitPlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> update(AuthContext auth, String id, JsonNode json) {
        Access.requireRole(auth, RoleCode.HR);
        ensureHr(auth);
        Boolean active = Body.of(json).bool("active");
        if (db.count("SELECT count(*) FROM \"BenefitPlan\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Benefit plan not found");
        }
        db.update("UPDATE \"BenefitPlan\" SET \"active\" = COALESCE(:a, \"active\"), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("a", active, "id", id));
        audit.record(auth.organizationId(), auth.userId(), Boolean.TRUE.equals(active) ? "BENEFIT_PLAN_ACTIVATED" : "BENEFIT_PLAN_DEACTIVATED", "BenefitPlan", id, null);
        return db.one("SELECT * FROM \"BenefitPlan\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> enroll(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String planId = in.req("planId", 200);
        String employeeId = in.str("employeeId") == null ? auth.employeeId() : in.str("employeeId");
        if (!employeeId.equals(auth.employeeId()) && !isHr(auth)) throw ApiException.forbidden("Only HR can enroll another employee");
        String org = auth.organizationId();
        if (db.count("SELECT count(*) FROM \"BenefitPlan\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"active\" = true", Db.params("id", planId, "org", org)) == 0) {
            throw ApiException.notFound("Active benefit plan not found");
        }
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" <> 'OFFBOARDED'", Db.params("id", employeeId, "org", org)) == 0) {
            throw ApiException.notFound("Employee not found");
        }
        db.update("""
                INSERT INTO "BenefitEnrollment" ("id","organizationId","planId","employeeId","status","enrolledAt","updatedAt")
                VALUES (:id,:org,:p,:e,'ACTIVE',now(),now())
                ON CONFLICT ("organizationId","planId","employeeId") DO UPDATE SET "status" = 'ACTIVE', "updatedAt" = now()
                """, Db.params("id", com.citisphere.core.common.Ids.newId(), "org", org, "p", planId, "e", employeeId));
        var enrollment = db.one("SELECT * FROM \"BenefitEnrollment\" WHERE \"organizationId\" = :org AND \"planId\" = :p AND \"employeeId\" = :e",
                Db.params("org", org, "p", planId, "e", employeeId)).orElseThrow();
        audit.record(org, auth.userId(), "BENEFIT_ENROLLED", "BenefitEnrollment", (String) enrollment.get("id"), Map.of("employeeId", employeeId, "planId", planId));
        return enrollment;
    }
}
