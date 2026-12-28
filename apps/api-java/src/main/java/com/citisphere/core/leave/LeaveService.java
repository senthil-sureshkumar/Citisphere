package com.citisphere.core.leave;

import com.citisphere.core.access.Access;
import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Notifier;
import com.citisphere.core.domain.LeavePolicy;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.repository.LeavePolicyRepository;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.webhooks.WebhookEmitter;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Leave requests, balances and decisions. A manager or HR decides, never the requester. */
@Service
public class LeaveService {
    /** Aliases of the joined policy columns in balances(); every other column belongs to the balance row (including "pending"). */
    private static final java.util.Set<String> POLICY_ALIASES =
            java.util.Set.of("pId", "pCode", "pName", "pAnnual", "pActive", "pCreated", "pUpdated", "pOrg");


    private final Db db;
    private final LeaveBalances yearly;
    private final LeavePolicyRepository policies;
    private final IndependentDecision independent;
    private final AuditWriter audit;
    private final Notifier notifier;
    private final WebhookEmitter webhooks;

    public LeaveService(Db db, LeavePolicyRepository policies, IndependentDecision independent, AuditWriter audit,
            Notifier notifier, WebhookEmitter webhooks, LeaveBalances yearly) {
        this.db = db;
        this.yearly = yearly;
        this.policies = policies;
        this.independent = independent;
        this.audit = audit;
        this.notifier = notifier;
        this.webhooks = webhooks;
    }

    /** Working days per calendar year between two dates (inclusive), skipping weekends and holidays. */
    public static TreeMap<Integer, Integer> weekdaysByYear(LocalDate start, LocalDate end, Set<LocalDate> holidays) {
        TreeMap<Integer, Integer> result = new TreeMap<>();
        for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
            DayOfWeek day = d.getDayOfWeek();
            if (day == DayOfWeek.SATURDAY || day == DayOfWeek.SUNDAY || holidays.contains(d)) continue;
            result.merge(d.getYear(), 1, Integer::sum);
        }
        return result;
    }

    private static LocalDate day(Instant i) {
        return i.atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static void ensureHr(AuthContext auth) {
        if (!Access.isOrganizationHr(auth)) throw ApiException.forbidden("Organization HR access is required");
    }

    private static boolean anyHr(AuthContext auth) {
        return auth.roles().stream().anyMatch(r -> r.role() == RoleCode.HR);
    }

    private Set<LocalDate> holidaySet(String org, LocalDate from, LocalDate to) {
        Set<LocalDate> set = new java.util.HashSet<>();
        for (var h : db.rows("SELECT \"holidayDate\" FROM \"Holiday\" WHERE \"organizationId\" = :org AND \"holidayDate\" >= :f AND \"holidayDate\" <= :t",
                Db.params("org", org, "f", from, "t", to))) {
            set.add(day((Instant) h.get("holidayDate")));
        }
        return set;
    }

    /** This year's balances only, so screens that list and total them never mix years. */
    @Transactional
    public List<Map<String, Object>> balances(AuthContext auth) {
        int year = LocalDate.now(ZoneOffset.UTC).getYear();
        yearly.ensure(auth.organizationId(), auth.employeeId(), List.of(year));
        List<Map<String, Object>> out = new ArrayList<>();
        for (var b : db.rows("""
                SELECT b.*, p."id" AS "pId", p."code" AS "pCode", p."name" AS "pName", p."annualDays" AS "pAnnual",
                       p."active" AS "pActive", p."createdAt" AS "pCreated", p."updatedAt" AS "pUpdated", p."organizationId" AS "pOrg"
                FROM "LeaveBalance" b JOIN "LeavePolicy" p ON p."id" = b."policyId"
                WHERE b."organizationId" = :org AND b."employeeId" = :emp AND b."year" = :year ORDER BY p."name"
                """, Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "year", year))) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (var e : b.entrySet()) if (!POLICY_ALIASES.contains(e.getKey())) row.put(e.getKey(), e.getValue());
            Map<String, Object> policy = new LinkedHashMap<>();
            policy.put("id", b.get("pId"));
            policy.put("organizationId", b.get("pOrg"));
            policy.put("code", b.get("pCode"));
            policy.put("name", b.get("pName"));
            policy.put("annualDays", b.get("pAnnual"));
            policy.put("active", b.get("pActive"));
            policy.put("createdAt", b.get("pCreated"));
            policy.put("updatedAt", b.get("pUpdated"));
            row.put("policy", policy);
            out.add(row);
        }
        return out;
    }

    public List<Map<String, Object>> policies(AuthContext auth) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var p : db.rows("""
                SELECT p.*, (SELECT count(*) FROM "LeaveBalance" b WHERE b."policyId" = p."id") AS "nb",
                       (SELECT count(*) FROM "LeaveRequest" r WHERE r."policyId" = p."id") AS "nr"
                FROM "LeavePolicy" p WHERE p."organizationId" = :org ORDER BY p."name" ASC
                """, Db.params("org", auth.organizationId()))) {
            Map<String, Object> row = new LinkedHashMap<>(p);
            Object nb = row.remove("nb");
            Object nr = row.remove("nr");
            row.put("_count", Map.of("balances", nb, "requests", nr));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public LeavePolicy createPolicy(AuthContext auth, Body in) {
        ensureHr(auth);
        String code = in.pattern("code", "^[A-Z0-9_-]{2,20}$", true).trim().toUpperCase();
        String name = in.req("name", 100).trim();
        BigDecimal days = annualDays(in, true);
        if (db.count("SELECT count(*) FROM \"LeavePolicy\" WHERE \"organizationId\" = :org AND \"code\" = :c",
                Db.params("org", auth.organizationId(), "c", code)) > 0) {
            throw ApiException.conflict("That leave policy code is already in use");
        }
        LeavePolicy policy = new LeavePolicy();
        policy.setOrganizationId(auth.organizationId());
        policy.setCode(code);
        policy.setName(name);
        policy.setAnnualDays(days);
        policy = policies.saveAndFlush(policy);
        int year = LocalDate.now(ZoneOffset.UTC).getYear();
        db.update("""
                INSERT INTO "LeaveBalance" ("id","organizationId","employeeId","policyId","year","entitled")
                SELECT replace(gen_random_uuid()::text, '-', ''), e."organizationId", e."id", :pid, :year, :days
                FROM "Employee" e WHERE e."organizationId" = :org AND e."status" <> 'OFFBOARDED'
                """, Db.params("pid", policy.getId(), "year", year, "days", days, "org", auth.organizationId()));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("code", code);
        meta.put("annualDays", days);
        audit.record(auth.organizationId(), auth.userId(), "LEAVE_POLICY_CREATED", "LeavePolicy", policy.getId(), meta);
        return policy;
    }

    private static BigDecimal annualDays(Body in, boolean required) {
        BigDecimal v = in.decimal("annualDays");
        if (v == null) {
            if (required) throw ApiException.badRequest("annualDays must be a number");
            return null;
        }
        if (v.compareTo(new BigDecimal("0.5")) < 0 || v.compareTo(new BigDecimal("365")) > 0) {
            throw ApiException.badRequest("annualDays must be between 0.5 and 365");
        }
        return v;
    }

    @Transactional
    public LeavePolicy updatePolicy(AuthContext auth, String id, Body in) {
        ensureHr(auth);
        LeavePolicy policy = policies.findById(id).filter(p -> p.getOrganizationId().equals(auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Leave policy not found"));
        String name = in.optNonEmpty("name", 100);
        BigDecimal days = annualDays(in, false);
        Boolean active = in.bool("active");
        if (name != null) policy.setName(name.trim());
        if (days != null) policy.setAnnualDays(days);
        if (active != null) policy.setActive(active);
        LeavePolicy updated = policies.saveAndFlush(policy);
        if (days != null) {
            db.update("UPDATE \"LeaveBalance\" SET \"entitled\" = :d WHERE \"organizationId\" = :org AND \"policyId\" = :p AND \"year\" >= :y",
                    Db.params("d", days, "org", auth.organizationId(), "p", id, "y", LocalDate.now(ZoneOffset.UTC).getYear()));
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("annualDays", days);
        meta.put("active", active);
        audit.record(auth.organizationId(), auth.userId(), "LEAVE_POLICY_UPDATED", "LeavePolicy", id, meta);
        return updated;
    }

    @Transactional
    public Map<String, Object> deletePolicy(AuthContext auth, String id) {
        ensureHr(auth);
        LeavePolicy policy = policies.findById(id).filter(p -> p.getOrganizationId().equals(auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Leave policy not found"));
        long used = db.count("SELECT (SELECT count(*) FROM \"LeaveBalance\" WHERE \"policyId\" = :id) + (SELECT count(*) FROM \"LeaveRequest\" WHERE \"policyId\" = :id)",
                Db.params("id", id));
        if (used > 0) throw ApiException.badRequest("Deactivate this policy instead; it already has employee balances or requests");
        policies.delete(policy);
        audit.record(auth.organizationId(), auth.userId(), "LEAVE_POLICY_DELETED", "LeavePolicy", id, null);
        return Map.of("deleted", true);
    }

    /* ---------------- holidays ---------------- */

    public List<Map<String, Object>> holidays(AuthContext auth, String year) {
        int parsed;
        try {
            parsed = year == null ? LocalDate.now(ZoneOffset.UTC).getYear() : Integer.parseInt(year);
        } catch (NumberFormatException e) {
            throw ApiException.badRequest("Holiday year must be between 2000 and 2100");
        }
        if (parsed < 2000 || parsed > 2100) throw ApiException.badRequest("Holiday year must be between 2000 and 2100");
        return db.rows("""
                SELECT * FROM "Holiday" WHERE "organizationId" = :org AND "holidayDate" >= :s AND "holidayDate" < :e
                ORDER BY "holidayDate" ASC
                """, Db.params("org", auth.organizationId(), "s", LocalDate.of(parsed, 1, 1), "e", LocalDate.of(parsed + 1, 1, 1)));
    }

    @Transactional
    public Map<String, Object> createHoliday(AuthContext auth, Body in) {
        ensureHr(auth);
        String name = in.req("name", 120).trim();
        LocalDate date = in.localDate("holidayDate", true);
        if (holidayOnDate(auth.organizationId(), date, null)) throw ApiException.conflict("A holiday already exists on that date");
        String id = com.citisphere.core.common.Ids.newId();
        db.update("INSERT INTO \"Holiday\" (\"id\",\"organizationId\",\"name\",\"holidayDate\",\"createdAt\",\"updatedAt\") VALUES (:id,:org,:n,:d,now(),now())",
                Db.params("id", id, "org", auth.organizationId(), "n", name, "d", date));
        audit.record(auth.organizationId(), auth.userId(), "HOLIDAY_CREATED", "Holiday", id, null);
        return db.one("SELECT * FROM \"Holiday\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    private boolean holidayOnDate(String org, LocalDate date, String exceptId) {
        return db.count("SELECT count(*) FROM \"Holiday\" WHERE \"organizationId\" = :org AND \"holidayDate\" = :d AND (CAST(:x AS text) IS NULL OR \"id\" <> :x)",
                Db.params("org", org, "d", date, "x", exceptId)) > 0;
    }

    @Transactional
    public Map<String, Object> updateHoliday(AuthContext auth, String id, Body in) {
        ensureHr(auth);
        if (db.count("SELECT count(*) FROM \"Holiday\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Holiday not found");
        }
        String name = in.optNonEmpty("name", 120);
        LocalDate date = in.localDate("holidayDate", false);
        if (date != null && holidayOnDate(auth.organizationId(), date, id)) throw ApiException.conflict("A holiday already exists on that date");
        db.update("UPDATE \"Holiday\" SET \"name\" = COALESCE(:n, \"name\"), \"holidayDate\" = COALESCE(:d, \"holidayDate\"), \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("n", name == null ? null : name.trim(), "d", date, "id", id));
        audit.record(auth.organizationId(), auth.userId(), "HOLIDAY_UPDATED", "Holiday", id, null);
        return db.one("SELECT * FROM \"Holiday\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> deleteHoliday(AuthContext auth, String id) {
        ensureHr(auth);
        if (db.update("DELETE FROM \"Holiday\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Holiday not found");
        }
        audit.record(auth.organizationId(), auth.userId(), "HOLIDAY_DELETED", "Holiday", id, null);
        return Map.of("deleted", true);
    }

    /* ---------------- requests ---------------- */

    private Map<String, Object> requestView(Map<String, Object> r) {
        Map<String, Object> row = new LinkedHashMap<>();
        for (var e : r.entrySet()) if (!e.getKey().startsWith("x_")) row.put(e.getKey(), e.getValue());
        Map<String, Object> policy = new LinkedHashMap<>();
        policy.put("id", r.get("x_pId"));
        policy.put("organizationId", r.get("organizationId"));
        policy.put("code", r.get("x_pCode"));
        policy.put("name", r.get("x_pName"));
        policy.put("annualDays", r.get("x_pAnnual"));
        policy.put("active", r.get("x_pActive"));
        policy.put("createdAt", r.get("x_pCreated"));
        policy.put("updatedAt", r.get("x_pUpdated"));
        row.put("policy", policy);
        Map<String, Object> employee = new LinkedHashMap<>();
        employee.put("id", r.get("x_eId"));
        employee.put("firstName", r.get("x_eFirst"));
        employee.put("lastName", r.get("x_eLast"));
        employee.put("jobTitle", r.get("x_eTitle"));
        employee.put("managerId", r.get("x_eManager"));
        row.put("employee", employee);
        return row;
    }

    public List<Map<String, Object>> list(AuthContext auth, String scope) {
        boolean all = !"mine".equals(scope) && anyHr(auth);
        var p = Db.params("org", auth.organizationId(), "emp", auth.employeeId());
        String where = all ? "r.\"organizationId\" = :org" : "r.\"organizationId\" = :org AND r.\"employeeId\" = :emp";
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT r.*, p."id" AS "x_pId", p."code" AS "x_pCode", p."name" AS "x_pName", p."annualDays" AS "x_pAnnual",
                       p."active" AS "x_pActive", p."createdAt" AS "x_pCreated", p."updatedAt" AS "x_pUpdated",
                       e."id" AS "x_eId", e."firstName" AS "x_eFirst", e."lastName" AS "x_eLast", e."jobTitle" AS "x_eTitle",
                       e."managerId" AS "x_eManager"
                FROM "LeaveRequest" r JOIN "LeavePolicy" p ON p."id" = r."policyId" JOIN "Employee" e ON e."id" = r."employeeId"
                WHERE""" + " " + " " + where + " ORDER BY r.\"createdAt\" DESC", p)) {
            out.add(requestView(r));
        }
        return out;
    }

    private Map<String, Object> requestRow(String id) {
        return db.one("SELECT * FROM \"LeaveRequest\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> create(AuthContext auth, Body in) {
        String policyId = in.req("policyId", 200);
        Instant startI = in.date("startDate", true);
        Instant endI = in.date("endDate", true);
        String reason = in.req("reason", 500).trim();
        LocalDate start = day(startI);
        LocalDate end = day(endI);
        if (end.isBefore(start)) throw ApiException.badRequest("Select a valid leave period");
        if (java.time.temporal.ChronoUnit.DAYS.between(start, end) > 366) {
            throw ApiException.badRequest("A leave request cannot span more than one year");
        }
        String org = auth.organizationId();
        var allocations = weekdaysByYear(start, end, holidaySet(org, start, end));
        int days = allocations.values().stream().mapToInt(Integer::intValue).sum();
        if (days < 1) throw ApiException.badRequest("The selected period contains no working days");
        Instant s = start.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant e = end.atStartOfDay().toInstant(ZoneOffset.UTC);
        long overlap = db.count("""
                SELECT count(*) FROM "LeaveRequest" WHERE "organizationId" = :org AND "employeeId" = :emp
                AND "status" IN ('PENDING','APPROVED') AND "startDate" <= :e AND "endDate" >= :s
                """, Db.params("org", org, "emp", auth.employeeId(), "s", s, "e", e));
        if (overlap > 0) throw ApiException.conflict("A pending or approved leave request already overlaps these dates");
        // Leave can be booked into next year before anyone has set it up.
        yearly.ensure(org, auth.employeeId(),
                LeaveBalances.openYears(allocations.keySet(), LocalDate.now(ZoneOffset.UTC).getYear()));
        var balances = db.rows("""
                SELECT b.*, p."active" AS "policyActive" FROM "LeaveBalance" b JOIN "LeavePolicy" p ON p."id" = b."policyId"
                WHERE b."organizationId" = :org AND b."employeeId" = :emp AND b."policyId" = :p AND b."year" IN (:years)
                """, Db.params("org", org, "emp", auth.employeeId(), "p", policyId, "years", new ArrayList<>(allocations.keySet())));
        if (balances.size() != allocations.size() || balances.stream().anyMatch(b -> !Boolean.TRUE.equals(b.get("policyActive")))) {
            throw ApiException.notFound("Active leave balance was not found for every year in this request");
        }
        for (var b : balances) {
            int year = ((Number) b.get("year")).intValue();
            int requested = allocations.getOrDefault(year, 0);
            BigDecimal available = ((BigDecimal) b.get("entitled")).subtract((BigDecimal) b.get("used")).subtract((BigDecimal) b.get("pending"));
            if (new BigDecimal(requested).compareTo(available) > 0) {
                throw ApiException.badRequest("Only " + available.stripTrailingZeros().toPlainString() + " days are available in " + year);
            }
        }
        String id = com.citisphere.core.common.Ids.newId();
        db.update("""
                INSERT INTO "LeaveRequest" ("id","organizationId","employeeId","policyId","startDate","endDate","days","reason","status","createdAt","updatedAt")
                VALUES (:id,:org,:emp,:p,:s,:e,:d,:r,'PENDING',now(),now())
                """, Db.params("id", id, "org", org, "emp", auth.employeeId(), "p", policyId, "s", s, "e", e, "d", days, "r", reason));
        for (var b : balances) {
            db.update("UPDATE \"LeaveBalance\" SET \"pending\" = \"pending\" + :d WHERE \"id\" = :id",
                    Db.params("d", allocations.getOrDefault(((Number) b.get("year")).intValue(), 0), "id", b.get("id")));
        }
        var manager = db.one("""
                SELECT m."userId" FROM "Employee" e JOIN "Employee" m ON m."id" = e."managerId" AND m."organizationId" = e."organizationId"
                WHERE e."id" = :emp AND e."organizationId" = :org
                """, Db.params("emp", auth.employeeId(), "org", org));
        if (manager.isPresent() && manager.get().get("userId") != null) {
            notifier.notify(org, (String) manager.get().get("userId"), "Leave request needs review",
                    auth.displayName() + " requested " + days + " workday" + (days == 1 ? "" : "s") + " of leave.", "/workspace/leave");
        }
        audit.record(org, auth.userId(), "LEAVE_REQUESTED", "LeaveRequest", id, Map.of("days", days));
        return requestRow(id);
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> decide(AuthContext auth, String id, Body in) {
        String decision = in.oneOf("decision", true, "APPROVED", "REJECTED");
        String note = in.has("note") ? in.opt("note", 500) : "";
        if (note == null) note = "";
        Map<String, Object> decided = decideInTransaction(auth, id, decision, note.trim());
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("leaveRequestId", id);
        payload.put("employeeId", decided.get("employeeId"));
        payload.put("startDate", decided.get("startDate"));
        payload.put("endDate", decided.get("endDate"));
        String event = "APPROVED".equals(decision) ? "leave.approved" : "leave.rejected";
        String orgId = auth.organizationId();
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        webhooks.emit(orgId, event, payload);
                    }
                });
        return decided;
    }

    private Map<String, Object> decideInTransaction(AuthContext auth, String id, String decision, String note) {
        String org = auth.organizationId();
        var request = db.one("""
                SELECT r.*, e."managerId" AS "x_manager", e."userId" AS "x_userId", p."name" AS "x_policyName"
                FROM "LeaveRequest" r JOIN "Employee" e ON e."id" = r."employeeId" JOIN "LeavePolicy" p ON p."id" = r."policyId"
                WHERE r."id" = :id AND r."organizationId" = :org
                """, Db.params("id", id, "org", org)).orElseThrow(() -> ApiException.notFound("Leave request not found"));
        if (!"PENDING".equals(String.valueOf(request.get("status")))) throw ApiException.badRequest("Only pending requests can be decided");
        boolean isManager = auth.employeeId() != null && auth.employeeId().equals(request.get("x_manager"));
        if (!Access.isOrganizationHr(auth) && !isManager) {
            throw ApiException.forbidden("Only the employee manager or organization HR can decide this request");
        }
        String employeeId = (String) request.get("employeeId");
        independent.assertIndependent(auth, employeeId, "Deciding a leave request");
        LocalDate start = day((Instant) request.get("startDate"));
        LocalDate end = day((Instant) request.get("endDate"));
        var allocations = weekdaysByYear(start, end, holidaySet(org, start, end));
        var balances = db.rows("""
                SELECT "id","year" FROM "LeaveBalance" WHERE "organizationId" = :org AND "employeeId" = :emp
                AND "policyId" = :p AND "year" IN (:years)
                """, Db.params("org", org, "emp", employeeId, "p", request.get("policyId"), "years", new ArrayList<>(allocations.keySet())));
        if (balances.size() != allocations.size()) throw ApiException.badRequest("Leave balances are incomplete for this request");
        int claimed = db.update("""
                UPDATE "LeaveRequest" SET "status" = CAST(:s AS "LeaveRequestStatus"), "reviewerUserId" = :u,
                "decisionNote" = :n, "decidedAt" = now(), "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "status" = 'PENDING'
                """, Db.params("s", decision, "u", auth.userId(), "n", note.isEmpty() ? null : note, "id", id, "org", org));
        if (claimed != 1) throw ApiException.conflict("This leave request has already been decided");
        for (var b : balances) {
            int d = allocations.getOrDefault(((Number) b.get("year")).intValue(), 0);
            String sql = "APPROVED".equals(decision)
                    ? "UPDATE \"LeaveBalance\" SET \"pending\" = \"pending\" - :d, \"used\" = \"used\" + :d WHERE \"id\" = :id"
                    : "UPDATE \"LeaveBalance\" SET \"pending\" = \"pending\" - :d WHERE \"id\" = :id";
            db.update(sql, Db.params("d", d, "id", b.get("id")));
        }
        if (request.get("x_userId") != null) {
            String lower = decision.toLowerCase();
            notifier.notify(org, (String) request.get("x_userId"), "Leave request " + lower,
                    auth.displayName() + " " + lower + " your " + request.get("x_policyName") + " request.", "/workspace/leave");
        }
        audit.recordWithReason(org, auth.userId(), "LEAVE_" + decision, "LeaveRequest", id, note.isEmpty() ? null : note, null);
        return requestRow(id);
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> cancel(AuthContext auth, String id) {
        String org = auth.organizationId();
        var request = db.one("SELECT * FROM \"LeaveRequest\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"employeeId\" = :emp",
                Db.params("id", id, "org", org, "emp", auth.employeeId())).orElseThrow(() -> ApiException.notFound("Leave request not found"));
        String status = String.valueOf(request.get("status"));
        if (!status.equals("PENDING") && !status.equals("APPROVED")) {
            throw ApiException.badRequest("Only pending or future approved requests can be cancelled");
        }
        Instant startInstant = (Instant) request.get("startDate");
        if (status.equals("APPROVED") && !startInstant.isAfter(Instant.now())) {
            throw ApiException.badRequest("Approved leave that has started must be corrected by HR");
        }
        LocalDate start = day(startInstant);
        LocalDate end = day((Instant) request.get("endDate"));
        var allocations = weekdaysByYear(start, end, holidaySet(org, start, end));
        var balances = db.rows("""
                SELECT "id","year" FROM "LeaveBalance" WHERE "organizationId" = :org AND "employeeId" = :emp
                AND "policyId" = :p AND "year" IN (:years)
                """, Db.params("org", org, "emp", auth.employeeId(), "p", request.get("policyId"), "years", new ArrayList<>(allocations.keySet())));
        if (balances.size() != allocations.size()) throw ApiException.badRequest("Leave balances are incomplete for this request");
        int claimed = db.update("""
                UPDATE "LeaveRequest" SET "status" = 'CANCELED', "decidedAt" = now(), "decisionNote" = 'Cancelled by employee', "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "employeeId" = :emp AND "status" = CAST(:st AS "LeaveRequestStatus")
                """, Db.params("id", id, "org", org, "emp", auth.employeeId(), "st", status));
        if (claimed != 1) throw ApiException.conflict("This leave request has already changed");
        for (var b : balances) {
            int d = allocations.getOrDefault(((Number) b.get("year")).intValue(), 0);
            String col = status.equals("APPROVED") ? "used" : "pending";
            db.update("UPDATE \"LeaveBalance\" SET \"" + col + "\" = \"" + col + "\" - :d WHERE \"id\" = :id", Db.params("d", d, "id", b.get("id")));
        }
        audit.record(org, auth.userId(), "LEAVE_CANCELED", "LeaveRequest", id, Map.of("previousStatus", status));
        return requestRow(id);
    }
}
