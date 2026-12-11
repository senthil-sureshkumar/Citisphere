package com.citisphere.core.hroperations;

import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Notifier;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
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
import com.citisphere.core.common.Rows;

/** Company assets and expense claims. */
@Service
public class HrOperationsService {


    private final Db db;
    private final AuditWriter audit;
    private final IndependentDecision independent;
    private final Notifier notifier;

    public HrOperationsService(Db db, AuditWriter audit, IndependentDecision independent, Notifier notifier) {
        this.db = db;
        this.audit = audit;
        this.independent = independent;
        this.notifier = notifier;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
    }

    private static void ensureHr(AuthContext a) {
        if (!isHr(a)) throw ApiException.forbidden("Organization HR access is required");
    }

    private static String scopeClause(AuthContext a, String scope, String alias) {
        return isHr(a) && !"mine".equals(scope) ? "" : " AND " + alias + ".\"employeeId\" = :emp";
    }
    public List<Map<String, Object>> assets(AuthContext auth, String scope) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT a.*, e."id" AS "e_id", e."firstName" AS "e_firstName", e."lastName" AS "e_lastName",
                       e."employeeNumber" AS "e_employeeNumber", e."departmentId" AS "e_departmentId"
                FROM "CompanyAsset" a LEFT JOIN "Employee" e ON e."id" = a."employeeId"
                WHERE a."organizationId" = :org""" + scopeClause(auth, scope, "a") + " ORDER BY a.\"createdAt\" DESC",
                Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("e_")) row.put(e.getKey(), e.getValue());
            row.put("employee", r.get("e_id") == null ? null : Rows.pick(r, "e_", "id", "firstName", "lastName", "employeeNumber", "departmentId"));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createAsset(AuthContext auth, JsonNode json) {
        ensureHr(auth);
        Body in = Body.of(json);
        String tag = in.pattern("assetTag", "^[A-Za-z0-9_-]{2,40}$", true).trim().toUpperCase();
        String name = in.req("name", 120).trim();
        String category = in.req("category", 80).trim();
        String serial = in.opt("serialNumber", 120);
        if (db.count("SELECT count(*) FROM \"CompanyAsset\" WHERE \"organizationId\" = :org AND \"assetTag\" = :t",
                Db.params("org", auth.organizationId(), "t", tag)) > 0) {
            throw ApiException.conflict("That asset tag is already in use");
        }
        String id = db.insert("CompanyAsset", Db.row("organizationId", auth.organizationId(), "assetTag", tag, "name", name,
                "category", category, "serialNumber", serial == null || serial.isBlank() ? null : serial.trim(),
                "status", "AVAILABLE", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "ASSET_CREATED", "CompanyAsset", id, null);
        return db.one("SELECT * FROM \"CompanyAsset\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> assign(AuthContext auth, String id, JsonNode json) {
        ensureHr(auth);
        String employeeId = Body.of(json).req("employeeId", 200);
        var asset = db.one("SELECT * FROM \"CompanyAsset\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Asset not found"));
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :e AND \"organizationId\" = :org AND \"status\" <> 'OFFBOARDED'",
                Db.params("e", employeeId, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Employee not found");
        }
        String status = String.valueOf(asset.get("status"));
        if (!status.equals("AVAILABLE") && !status.equals("MAINTENANCE")) throw ApiException.conflict("Only an available asset can be assigned");
        db.update("UPDATE \"CompanyAsset\" SET \"employeeId\" = :e, \"status\" = 'ASSIGNED', \"assignedAt\" = now(), \"returnedAt\" = NULL, \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("e", employeeId, "id", id));
        audit.record(auth.organizationId(), auth.userId(), "ASSET_ASSIGNED", "CompanyAsset", id, Map.of("employeeId", employeeId));
        return db.one("SELECT * FROM \"CompanyAsset\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> returnAsset(AuthContext auth, String id, JsonNode json) {
        ensureHr(auth);
        String note = json == null || json.isNull() ? null : Body.of(json).opt("note", 300);
        var asset = db.one("SELECT * FROM \"CompanyAsset\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Asset not found"));
        if (!"ASSIGNED".equals(String.valueOf(asset.get("status")))) throw ApiException.badRequest("Only an assigned asset can be returned");
        db.update("UPDATE \"CompanyAsset\" SET \"employeeId\" = NULL, \"status\" = 'AVAILABLE', \"returnedAt\" = now(), \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("id", id));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("previousEmployeeId", asset.get("employeeId"));
        meta.put("note", note == null || note.isBlank() ? null : note.trim());
        audit.record(auth.organizationId(), auth.userId(), "ASSET_RETURNED", "CompanyAsset", id, meta);
        return db.one("SELECT * FROM \"CompanyAsset\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    public List<Map<String, Object>> expenses(AuthContext auth, String scope) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT c.*, e."id" AS "e_id", e."firstName" AS "e_firstName", e."lastName" AS "e_lastName",
                       e."employeeNumber" AS "e_employeeNumber", e."managerId" AS "e_managerId", e."departmentId" AS "e_departmentId"
                FROM "ExpenseClaim" c JOIN "Employee" e ON e."id" = c."employeeId"
                WHERE c."organizationId" = :org""" + scopeClause(auth, scope, "c") + " ORDER BY c.\"createdAt\" DESC",
                Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("e_")) row.put(e.getKey(), e.getValue());
            row.put("employee", Rows.pick(r, "e_", "id", "firstName", "lastName", "employeeNumber", "managerId", "departmentId"));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createExpense(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String category = in.req("category", 80).trim();
        BigDecimal amount = in.decimal("amount");
        if (amount == null || amount.compareTo(new BigDecimal("0.01")) < 0 || amount.compareTo(new BigDecimal("100000000")) > 0
                || amount.stripTrailingZeros().scale() > 2) {
            throw ApiException.badRequest("amount must be a number between 0.01 and 100000000 with at most 2 decimal places");
        }
        String currency = in.has("currency") && !in.isNull("currency") ? in.pattern("currency", "^[A-Za-z]{3}$", true) : "INR";
        LocalDate incurred = in.localDate("incurredOn", true);
        String description = in.req("description", 1000).trim();
        if (incurred.atStartOfDay().toInstant(ZoneOffset.UTC).isAfter(Instant.now())) {
            throw ApiException.badRequest("Expense date cannot be in the future");
        }
        String id = db.insert("ExpenseClaim", Db.row("organizationId", auth.organizationId(), "employeeId", auth.employeeId(),
                "category", category, "amount", amount, "currency", currency.trim().toUpperCase(), "incurredOn", incurred,
                "description", description, "status", "SUBMITTED", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("amount", amount);
        meta.put("currency", currency);
        audit.record(auth.organizationId(), auth.userId(), "EXPENSE_SUBMITTED", "ExpenseClaim", id, meta);
        return db.one("SELECT * FROM \"ExpenseClaim\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> decide(AuthContext auth, String id, JsonNode json) {
        Body in = Body.of(json);
        String status = in.oneOf("status", true, "APPROVED", "REJECTED");
        String note = in.req("note", 500).trim();
        var claim = db.one("""
                SELECT c.*, e."managerId" AS "e_managerId", e."userId" AS "e_userId" FROM "ExpenseClaim" c
                JOIN "Employee" e ON e."id" = c."employeeId" WHERE c."id" = :id AND c."organizationId" = :org
                """, Db.params("id", id, "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Expense claim not found"));
        if (!isHr(auth) && !(auth.employeeId() != null && auth.employeeId().equals(claim.get("e_managerId")))) {
            throw ApiException.forbidden("Only the employee manager or organization HR can decide this expense");
        }
        independent.assertIndependent(auth, (String) claim.get("employeeId"), "Deciding an expense claim");
        int changed = db.update("""
                UPDATE "ExpenseClaim" SET "status" = CAST(:s AS "ExpenseStatus"), "reviewerUserId" = :u, "decisionNote" = :n,
                "decidedAt" = now(), "updatedAt" = now() WHERE "id" = :id AND "organizationId" = :org AND "status" = 'SUBMITTED'
                """, Db.params("s", status, "u", auth.userId(), "n", note, "id", id, "org", auth.organizationId()));
        if (changed != 1) throw ApiException.conflict("This expense claim has already been decided");
        if (claim.get("e_userId") != null) {
            notifier.notify(auth.organizationId(), (String) claim.get("e_userId"), "Expense claim " + status.toLowerCase(), note, "/workspace/expenses");
        }
        audit.recordWithReason(auth.organizationId(), auth.userId(), "EXPENSE_" + status, "ExpenseClaim", id, note, null);
        return db.one("SELECT * FROM \"ExpenseClaim\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> markPaid(AuthContext auth, String id) {
        ensureHr(auth);
        var claim = db.one("SELECT \"employeeId\" FROM \"ExpenseClaim\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()));
        if (claim.isPresent()) independent.assertIndependent(auth, (String) claim.get().get("employeeId"), "Paying an expense claim");
        int changed = db.update("UPDATE \"ExpenseClaim\" SET \"status\" = 'PAID', \"paidAt\" = now(), \"updatedAt\" = now() WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" = 'APPROVED'",
                Db.params("id", id, "org", auth.organizationId()));
        if (changed != 1) throw ApiException.conflict("Only an approved expense can be marked paid");
        audit.record(auth.organizationId(), auth.userId(), "EXPENSE_PAID", "ExpenseClaim", id, null);
        return db.one("SELECT * FROM \"ExpenseClaim\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }
}
