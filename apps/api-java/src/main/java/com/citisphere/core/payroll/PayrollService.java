package com.citisphere.core.payroll;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** HR prepares, an organization executive approves, never the same person. */
@Service
public class PayrollService {

    private static final List<String> ORDER = List.of("DRAFT", "VALIDATING", "READY", "APPROVED", "PAID");
    private static final List<String> MONEY = List.of("basePay", "allowances", "deductions", "hra", "specialAllowance",
            "bonus", "lossOfPay", "providentFund", "esic", "professionalTax", "tds");

    private final Db db;
    private final AuditWriter audit;

    public PayrollService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
    }

    private static boolean isExecutive(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.EXECUTIVE && r.scope() == ScopeType.ORGANIZATION);
    }

    private static void ensurePrivileged(AuthContext a) {
        if (!isHr(a) && !isExecutive(a)) {
            throw ApiException.forbidden("Payroll access requires organization HR or executive permission");
        }
    }

    private Map<String, String> actorNames(String org, List<Object> ids) {
        List<Object> clean = ids.stream().filter(i -> i != null).distinct().toList();
        Map<String, String> names = new HashMap<>();
        if (clean.isEmpty()) return names;
        for (var u : db.rows("""
                SELECT u."id", u."email", e."firstName", e."lastName" FROM "User" u LEFT JOIN "Employee" e ON e."userId" = u."id"
                WHERE u."organizationId" = :org AND u."id" IN (:ids)
                """, Db.params("org", org, "ids", clean))) {
            names.put((String) u.get("id"), u.get("firstName") == null ? (String) u.get("email")
                    : (u.get("firstName") + " " + u.get("lastName")).trim());
        }
        return names;
    }

    private Map<String, Object> withActors(Map<String, Object> run, Map<String, String> names) {
        Map<String, Object> out = new LinkedHashMap<>(run);
        out.put("preparedBy", Map.of("name", names.getOrDefault((String) run.get("createdByUserId"), "Unknown user")));
        String approver = (String) run.get("approvedByUserId");
        out.put("approvedBy", approver == null ? null : Map.of("name", names.getOrDefault(approver, "Unknown user")));
        return out;
    }

    public List<Map<String, Object>> me(AuthContext auth) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT i.*, r."id" AS "x_id", r."periodStart" AS "x_ps", r."periodEnd" AS "x_pe", r."payDate" AS "x_pd",
                       r."currency" AS "x_cur", r."status" AS "x_st", r."createdByUserId" AS "x_cb", r."approvedByUserId" AS "x_ab",
                       r."approvedAt" AS "x_aa", r."paidAt" AS "x_pa", r."createdAt" AS "x_ca", r."updatedAt" AS "x_ua"
                FROM "PayrollItem" i JOIN "PayrollRun" r ON r."id" = i."payrollRunId"
                WHERE i."organizationId" = :org AND i."employeeId" = :emp AND r."status" IN ('APPROVED','PAID')
                ORDER BY i."createdAt" DESC
                """, Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) row.put(e.getKey(), e.getValue());
            Map<String, Object> run = new LinkedHashMap<>();
            run.put("id", r.get("x_id"));
            run.put("organizationId", r.get("organizationId"));
            run.put("periodStart", r.get("x_ps"));
            run.put("periodEnd", r.get("x_pe"));
            run.put("payDate", r.get("x_pd"));
            run.put("currency", r.get("x_cur"));
            run.put("status", r.get("x_st"));
            run.put("createdByUserId", r.get("x_cb"));
            run.put("approvedByUserId", r.get("x_ab"));
            run.put("approvedAt", r.get("x_aa"));
            run.put("paidAt", r.get("x_pa"));
            run.put("createdAt", r.get("x_ca"));
            run.put("updatedAt", r.get("x_ua"));
            row.put("run", run);
            out.add(row);
        }
        return out;
    }

    private static double num(Object v) {
        return v == null ? 0 : ((Number) v).doubleValue();
    }

    /** Executives approve runs from totals; per-employee pay stays with HR and each employee's own payslip. */
    public List<Map<String, Object>> runs(AuthContext auth) {
        ensurePrivileged(auth);
        String org = auth.organizationId();
        List<Map<String, Object>> runs = db.rows("SELECT * FROM \"PayrollRun\" WHERE \"organizationId\" = :org ORDER BY \"payDate\" DESC", Db.params("org", org));
        Map<String, List<Map<String, Object>>> itemsByRun = new HashMap<>();
        for (var i : db.rows("""
                SELECT "payrollRunId","basePay","allowances","deductions","hra","specialAllowance","bonus","lossOfPay",
                       "providentFund","esic","professionalTax","tds","netPay"
                FROM "PayrollItem" WHERE "organizationId" = :org
                """, Db.params("org", org))) {
            itemsByRun.computeIfAbsent((String) i.get("payrollRunId"), k -> new ArrayList<>()).add(i);
        }
        List<Object> actorIds = new ArrayList<>();
        for (var r : runs) {
            actorIds.add(r.get("createdByUserId"));
            actorIds.add(r.get("approvedByUserId"));
        }
        Map<String, String> names = actorNames(org, actorIds);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var raw : runs) {
            List<Map<String, Object>> items = itemsByRun.getOrDefault((String) raw.get("id"), List.of());
            Map<String, Object> run = withActors(raw, names);
            double gross = 0, deductions = 0, net = 0;
            for (var item : items) {
                gross += num(item.get("basePay")) + num(item.get("allowances"));
                deductions += num(item.get("deductions"));
                net += num(item.get("netPay"));
            }
            Map<String, Object> totals = new LinkedHashMap<>();
            totals.put("gross", gross);
            totals.put("deductions", deductions);
            totals.put("net", net);
            run.put("_count", Map.of("items", items.size()));
            run.put("items", isHr(auth) ? stripRunId(items) : List.of());
            run.put("totals", totals);
            out.add(run);
        }
        return out;
    }

    private static List<Map<String, Object>> stripRunId(List<Map<String, Object>> items) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var i : items) {
            Map<String, Object> m = new LinkedHashMap<>(i);
            m.remove("payrollRunId");
            out.add(m);
        }
        return out;
    }

    public Map<String, Object> run(AuthContext auth, String id) {
        if (!isHr(auth)) throw ApiException.forbidden("Individual payroll lines require organization HR access");
        String org = auth.organizationId();
        var row = db.one("SELECT * FROM \"PayrollRun\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Payroll run not found"));
        List<Map<String, Object>> items = new ArrayList<>();
        for (var r : db.rows("""
                SELECT i.*, e."id" AS "x_id", e."employeeNumber" AS "x_num", e."firstName" AS "x_f", e."lastName" AS "x_l", e."jobTitle" AS "x_j"
                FROM "PayrollItem" i JOIN "Employee" e ON e."id" = i."employeeId" WHERE i."payrollRunId" = :id AND i."organizationId" = :org
                """, Db.params("id", id, "org", org))) {
            Map<String, Object> item = new LinkedHashMap<>();
            for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) item.put(e.getKey(), e.getValue());
            Map<String, Object> emp = new LinkedHashMap<>();
            emp.put("id", r.get("x_id"));
            emp.put("employeeNumber", r.get("x_num"));
            emp.put("firstName", r.get("x_f"));
            emp.put("lastName", r.get("x_l"));
            emp.put("jobTitle", r.get("x_j"));
            item.put("employee", emp);
            items.add(item);
        }
        Map<String, Object> out = withActors(row, actorNames(org, List.of(row.get("createdByUserId"),
                row.get("approvedByUserId") == null ? "" : row.get("approvedByUserId"))));
        out.put("items", items);
        return out;
    }

    private static double money(Body b, String key, double fallback) {
        BigDecimal v = b.decimal(key);
        if (v == null) return fallback;
        if (v.signum() < 0) throw ApiException.badRequest(key + " must not be less than 0");
        if (v.scale() > 2 && v.stripTrailingZeros().scale() > 2) throw ApiException.badRequest(key + " must be a number conforming to the specified constraints");
        return v.doubleValue();
    }

    private static double req(Body b, String key) {
        if (b.decimal(key) == null) throw ApiException.badRequest(key + " must be a number conforming to the specified constraints");
        return money(b, key, 0);
    }

    private static double r2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    public Map<String, Object> estimate(AuthContext auth, Body in) {
        if (!isHr(auth)) throw ApiException.forbidden("Organization HR access is required to prepare payroll");
        double base = req(in, "basePay");
        double hra = money(in, "hra", 0);
        double special = money(in, "specialAllowance", 0);
        double bonus = money(in, "bonus", 0);
        double lop = money(in, "lossOfPay", 0);
        double gross = base + hra + special + bonus;
        double pf = r2(Math.min(base, 15_000) * 0.12);
        double esic = gross <= 21_000 ? r2(gross * 0.0075) : 0;
        Map<String, Object> tax = Statutory.estimateMonthlyTds(base, hra, special, bonus, lop);
        double monthlyTds = (double) tax.get("monthlyTds");
        double deductions = lop + pf + esic + monthlyTds;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("grossPay", gross);
        out.put("providentFund", pf);
        out.put("esic", esic);
        out.put("tds", monthlyTds);
        out.put("incomeTax", tax);
        out.put("estimatedNetPay", Math.max(0, r2(gross - deductions)));
        out.put("notes", List.of(
                "Income tax uses the new regime and assumes this month repeats for twelve months; override it if declarations or earlier months differ.",
                "Professional tax is not estimated: enter the amount your state or local body requires."));
        return out;
    }

    private static BigDecimal bd(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP);
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, Body in) {
        if (!isHr(auth)) throw ApiException.forbidden("Organization HR access is required to prepare payroll");
        Instant periodStart = in.date("periodStart", true);
        Instant periodEnd = in.date("periodEnd", true);
        Instant payDate = in.date("payDate", true);
        String currency = in.str("currency");
        JsonNode items = in.raw("items");
        if (items == null || !items.isArray()) throw ApiException.badRequest("items must be an array");
        if (items.isEmpty()) throw ApiException.badRequest("Add at least one employee to the payroll run");
        String org = auth.organizationId();
        List<Body> lines = new ArrayList<>();
        java.util.LinkedHashSet<String> ids = new java.util.LinkedHashSet<>();
        for (JsonNode n : items) {
            Body line = Body.of(n);
            ids.add(line.req("employeeId", 200));
            lines.add(line);
        }
        long valid = db.count("SELECT count(*) FROM \"Employee\" WHERE \"organizationId\" = :org AND \"status\" = 'ACTIVE' AND \"id\" IN (:ids)",
                Db.params("org", org, "ids", new ArrayList<>(ids)));
        if (valid != ids.size()) throw ApiException.badRequest("One or more payroll employees are invalid");
        String runId = Ids.newId();
        db.update("""
                INSERT INTO "PayrollRun" ("id","organizationId","periodStart","periodEnd","payDate","currency","status","createdByUserId","createdAt","updatedAt")
                VALUES (:id,:org,:ps,:pe,:pd,:cur,'DRAFT',:u,now(),now())
                """, Db.params("id", runId, "org", org, "ps", periodStart.atZone(ZoneOffset.UTC).toLocalDate(),
                "pe", periodEnd.atZone(ZoneOffset.UTC).toLocalDate(), "pd", payDate.atZone(ZoneOffset.UTC).toLocalDate(),
                "cur", currency == null || currency.isBlank() ? "INR" : currency.trim().toUpperCase(), "u", auth.userId()));
        for (Body line : lines) {
            double base = req(line, "basePay");
            double hra = money(line, "hra", 0);
            double allowancesField = money(line, "allowances", 0);
            double special = line.decimal("specialAllowance") != null ? money(line, "specialAllowance", 0) : allowancesField;
            double bonus = money(line, "bonus", 0);
            double lop = money(line, "lossOfPay", 0);
            double gross = base + hra + special + bonus;
            double pf = line.decimal("providentFund") != null ? money(line, "providentFund", 0) : r2(Math.min(base, 15_000) * 0.12);
            double esic = line.decimal("esic") != null ? money(line, "esic", 0) : (gross <= 21_000 ? r2(gross * 0.0075) : 0);
            double pt = money(line, "professionalTax", 0);
            double tds = line.decimal("tds") != null ? money(line, "tds", 0) : Statutory.monthlyTds(base, hra, special, bonus, lop);
            double deductions = line.decimal("deductions") != null ? money(line, "deductions", 0) : lop + pf + esic + pt + tds;
            db.update("""
                    INSERT INTO "PayrollItem" ("id","organizationId","payrollRunId","employeeId","basePay","allowances","deductions","hra",
                      "specialAllowance","bonus","lossOfPay","providentFund","esic","professionalTax","tds","netPay","status","createdAt","updatedAt")
                    VALUES (:id,:org,:run,:emp,:base,:allow,:ded,:hra,:sp,:bonus,:lop,:pf,:esic,:pt,:tds,:net,'PENDING',now(),now())
                    """, Db.params("id", Ids.newId(), "org", org, "run", runId, "emp", line.req("employeeId", 200), "base", bd(base),
                    "allow", bd(hra + special + bonus), "ded", bd(deductions), "hra", bd(hra), "sp", bd(special), "bonus", bd(bonus),
                    "lop", bd(lop), "pf", bd(pf), "esic", bd(esic), "pt", bd(pt), "tds", bd(tds), "net", bd(Math.max(0, gross - deductions))));
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("employeeCount", lines.size());
        meta.put("payDate", in.str("payDate"));
        audit.record(org, auth.userId(), "PAYROLL_RUN_CREATED", "PayrollRun", runId, meta);
        return runWithItems(runId);
    }

    private Map<String, Object> runWithItems(String id) {
        Map<String, Object> run = new LinkedHashMap<>(db.one("SELECT * FROM \"PayrollRun\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
        run.put("items", db.rows("SELECT * FROM \"PayrollItem\" WHERE \"payrollRunId\" = :id", Db.params("id", id)));
        return run;
    }

    @Transactional
    public Map<String, Object> updateStatus(AuthContext auth, String id, Body in) {
        ensurePrivileged(auth);
        String status = in.oneOf("status", true, "DRAFT", "VALIDATING", "READY", "APPROVED", "PAID");
        String org = auth.organizationId();
        var run = db.one("SELECT * FROM \"PayrollRun\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Payroll run not found"));
        String current = String.valueOf(run.get("status"));
        int requested = ORDER.indexOf(status);
        int cur = ORDER.indexOf(current);
        if (requested <= cur) throw ApiException.conflict("The payroll run is already " + current + "; reload it before changing it");
        if (requested != cur + 1) {
            throw ApiException.badRequest("Payroll can only advance from " + current + " to "
                    + (cur + 1 < ORDER.size() ? ORDER.get(cur + 1) : "no further status"));
        }
        if (status.equals("APPROVED") && !isExecutive(auth)) throw ApiException.forbidden("An organization executive must approve payroll");
        if (status.equals("APPROVED") && auth.userId().equals(run.get("createdByUserId"))) {
            throw ApiException.forbidden("Separation of duties: the person who prepared a payroll run cannot approve it");
        }
        if (!status.equals("APPROVED") && !status.equals("PAID") && !isHr(auth)) {
            throw ApiException.forbidden("Organization HR access is required for payroll preparation");
        }
        int claimed = db.update("""
                UPDATE "PayrollRun" SET "status" = CAST(:s AS "PayrollRunStatus"),
                  "approvedByUserId" = CASE WHEN :s = 'APPROVED' THEN :u ELSE "approvedByUserId" END,
                  "approvedAt" = CASE WHEN :s = 'APPROVED' THEN now() ELSE "approvedAt" END,
                  "paidAt" = CASE WHEN :s = 'PAID' THEN now() ELSE "paidAt" END, "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "status" = CAST(:cur AS "PayrollRunStatus")
                """, Db.params("s", status, "u", auth.userId(), "id", id, "org", org, "cur", current));
        if (claimed == 0) throw ApiException.conflict("The payroll run was changed by another request; reload it");
        if (status.equals("READY") || status.equals("PAID")) {
            db.update("UPDATE \"PayrollItem\" SET \"status\" = CAST(:s AS \"PayrollItemStatus\"), \"updatedAt\" = now() WHERE \"payrollRunId\" = :id AND \"organizationId\" = :org",
                    Db.params("s", status.equals("READY") ? "VALIDATED" : "PAID", "id", id, "org", org));
        }
        audit.record(org, auth.userId(), "PAYROLL_" + status, "PayrollRun", id, null);
        return runWithItems(id);
    }
}
