package com.citisphere.core.insights;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.citisphere.core.workforce.WorkforceHistoryService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Scoped analytics, history and explainable insights. */
@Service
public class InsightsService {


    private final Db db;
    private final WorkforceHistoryService history;
    private final ObjectMapper mapper;

    public InsightsService(Db db, WorkforceHistoryService history, ObjectMapper mapper) {
        this.db = db;
        this.history = history;
        this.mapper = mapper;
    }

    private static Access.Scope access(AuthContext auth) {
        Access.requireRole(auth, RoleCode.HR, RoleCode.EXECUTIVE);
        return Access.resolve(auth, EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
    }

    private static LocalDate day(Object v) {
        return ((Instant) v).atZone(ZoneOffset.UTC).toLocalDate();
    }

    private static Instant startOf(LocalDate d, String tz) {
        return d.atStartOfDay(ZoneId.of(tz)).toInstant();
    }

    private static Instant endOf(LocalDate d, String tz) {
        return d.atTime(LocalTime.of(23, 59, 59, 999_000_000)).atZone(ZoneId.of(tz)).toInstant();
    }

    private static Instant min(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }

    private String timezone(String org) {
        String tz = db.one("SELECT \"timezone\" FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", org)).map(m -> (String) m.get("timezone"))
                .orElseThrow(() -> ApiException.badRequest("Organization not found"));
        try {
            ZoneId.of(tz);
        } catch (java.time.DateTimeException e) {
            throw ApiException.badRequest("The organization timezone is not configured correctly");
        }
        return tz;
    }

    private static boolean activeStatus(String status) {
        return status.equals("ACTIVE") || status.equals("LEAVE_OF_ABSENCE");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> summary(AuthContext auth, String fromInput, String toInput) {
        Access.Scope a = access(auth);
        String org = a.organizationId();
        String tz = timezone(org);
        LocalDate today = Instant.now().atZone(ZoneId.of(tz)).toLocalDate();
        LocalDate to;
        LocalDate from;
        try {
            to = toInput != null && !toInput.isEmpty() ? LocalDate.parse(toInput.substring(0, Math.min(10, toInput.length()))) : today;
            from = fromInput != null && !fromInput.isEmpty() ? LocalDate.parse(fromInput.substring(0, Math.min(10, fromInput.length()))) : to.minusDays(29);
        } catch (java.time.format.DateTimeParseException e) {
            throw ApiException.badRequest("The workforce analytics date range is invalid");
        }
        if (from.isAfter(to)) throw ApiException.badRequest("The workforce analytics date range is invalid");
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days > 366) throw ApiException.badRequest("Workforce analytics supports a maximum range of 366 days");
        String dept = a.kind() == Access.Kind.DEPARTMENT ? a.departmentId() : null;
        var p = Db.params("org", org, "dept", dept, "from", from, "to", to, "iFrom", startOf(from, tz), "iTo", endOf(to, tz), "iToCapped", min(endOf(to, tz), Instant.now()), "today", today);
        String empScope = dept != null ? " AND \"departmentId\" = :dept" : "";

        List<Map<String, Object>> employees = db.rows("SELECT \"id\",\"status\",\"departmentId\",\"teamId\" FROM \"Employee\" WHERE \"organizationId\" = :org" + empScope, p);
        String inEmployees = "e.\"organizationId\" = :org" + (dept != null ? " AND e.\"departmentId\" = :dept" : "");
        List<Map<String, Object>> departments = db.rows("SELECT \"id\",\"name\" FROM \"Department\" WHERE \"organizationId\" = :org" + (dept != null ? " AND \"id\" = :dept" : ""), p);
        List<Map<String, Object>> teams = db.rows("SELECT \"id\",\"name\",\"departmentId\" FROM \"Team\" WHERE \"organizationId\" = :org" + empScope, p);
        List<Map<String, Object>> attendance = db.rows("SELECT a.\"workDate\", a.\"checkOutAt\" FROM \"AttendanceEntry\" a JOIN \"Employee\" e ON e.\"id\" = a.\"employeeId\" WHERE a.\"organizationId\" = :org AND " + inEmployees
                + " AND a.\"workDate\" >= :from AND a.\"workDate\" <= :to ORDER BY a.\"workDate\" ASC", p);
        List<Map<String, Object>> leave = db.rows("SELECT r.\"startDate\", r.\"days\", r.\"status\" FROM \"LeaveRequest\" r JOIN \"Employee\" e ON e.\"id\" = r.\"employeeId\" WHERE r.\"organizationId\" = :org AND " + inEmployees
                + " AND r.\"startDate\" >= :from AND r.\"startDate\" <= :to ORDER BY r.\"startDate\" ASC", p);
        List<Map<String, Object>> pulses = db.rows("""
                SELECT pu."id", pu."title", pu."closesAt", pu."minimumResponses" FROM "EngagementPulse" pu
                WHERE pu."organizationId" = :org AND pu."status" IN ('OPEN','CLOSED') AND pu."closesAt" >= :iFrom AND pu."closesAt" <= :iToCapped
                AND EXISTS (SELECT 1 FROM "EngagementResponse" r WHERE r."pulseId" = pu."id"
                """ + (dept != null ? " AND r.\"departmentId\" = :dept" : "") + ")", p);
        Map<String, List<Integer>> scores = new HashMap<>();
        if (!pulses.isEmpty()) {
            List<Object> ids = new ArrayList<>();
            for (var pu : pulses) ids.add(pu.get("id"));
            for (var r : db.rows("SELECT \"pulseId\",\"score\" FROM \"EngagementResponse\" WHERE \"pulseId\" IN (:ids)" + (dept != null ? " AND \"departmentId\" = :dept" : ""), Db.params("ids", ids, "dept", dept))) {
                scores.computeIfAbsent((String) r.get("pulseId"), k -> new ArrayList<>()).add(((Number) r.get("score")).intValue());
            }
        }
        List<Map<String, Object>> reviews = db.rows("SELECT v.\"completedAt\", v.\"rating\" FROM \"PerformanceReview\" v JOIN \"Employee\" e ON e.\"id\" = v.\"employeeId\" WHERE v.\"organizationId\" = :org AND " + inEmployees
                + " AND v.\"status\" = 'COMPLETE' AND v.\"completedAt\" >= :iFrom AND v.\"completedAt\" <= :iTo ORDER BY v.\"completedAt\" ASC", p);
        long openings = db.count("SELECT count(*) FROM \"JobOpening\" WHERE \"organizationId\" = :org AND \"status\" = 'OPEN'" + empScope, p);
        long candidates = db.count("""
                SELECT count(DISTINCT a."candidateId") FROM "JobApplication" a JOIN "JobOpening" j ON j."id" = a."jobOpeningId"
                WHERE a."organizationId" = :org AND a."stage" NOT IN ('HIRED','REJECTED') AND j."status" = 'OPEN'""" + (dept != null ? " AND j.\"departmentId\" = :dept" : ""), p);
        long pendingLeave = db.count("SELECT count(*) FROM \"LeaveRequest\" r JOIN \"Employee\" e ON e.\"id\" = r.\"employeeId\" WHERE r.\"organizationId\" = :org AND " + inEmployees + " AND r.\"status\" = 'PENDING'", p);
        List<Map<String, Object>> goals = db.rows("SELECT g.\"progress\", g.\"status\", g.\"targetDate\" FROM \"PerformanceGoal\" g JOIN \"Employee\" e ON e.\"id\" = g.\"employeeId\" WHERE g.\"organizationId\" = :org AND " + inEmployees + " AND g.\"status\" <> 'CANCELED'", p);
        long overdueReviews = db.count("SELECT count(*) FROM \"PerformanceReview\" v JOIN \"Employee\" e ON e.\"id\" = v.\"employeeId\" WHERE v.\"organizationId\" = :org AND " + inEmployees + " AND v.\"status\" <> 'COMPLETE' AND v.\"dueDate\" < :today", p);
        double payrollNet = 0;
        long payrollRecords = 0;
        if (a.role() == RoleCode.HR) {
            var pay = db.one("""
                    SELECT coalesce(sum(i."netPay"),0) AS "net", count(*) AS "n" FROM "PayrollItem" i JOIN "Employee" e ON e."id" = i."employeeId" JOIN "PayrollRun" r ON r."id" = i."payrollRunId"
                    WHERE i."organizationId" = :org AND""" + " " + inEmployees + " AND r.\"status\" IN ('APPROVED','PAID')", p).orElseThrow();
            payrollNet = ((Number) pay.get("net")).doubleValue();
            payrollRecords = ((Number) pay.get("n")).longValue();
        }
        List<Map<String, Object>> audit = dept != null ? List.of() : db.rows("SELECT \"id\",\"action\",\"resourceType\",\"createdAt\" FROM \"AuditLog\" WHERE \"organizationId\" = :org ORDER BY \"createdAt\" DESC LIMIT 12", p);

        Map<Object, Integer> deptCounts = new HashMap<>();
        Map<Object, Integer> teamCounts = new HashMap<>();
        int activeCount = 0;
        for (var e : employees) {
            if (!activeStatus(String.valueOf(e.get("status")))) continue;
            activeCount++;
            deptCounts.merge(e.get("departmentId") == null ? "\0" : e.get("departmentId"), 1, Integer::sum);
            teamCounts.merge(e.get("teamId") == null ? "\0" : e.get("teamId"), 1, Integer::sum);
        }
        List<Map<String, Object>> deptBreakdown = new ArrayList<>();
        for (var d : departments) deptBreakdown.add(Db.row("id", d.get("id"), "name", d.get("name"), "count", deptCounts.getOrDefault(d.get("id"), 0)));
        deptBreakdown.sort(Comparator.comparing((Map<String, Object> m) -> -(Integer) m.get("count")).thenComparing(m -> (String) m.get("name")));
        if (deptCounts.getOrDefault("\0", 0) > 0) deptBreakdown.add(Db.row("id", null, "name", "Unassigned", "count", deptCounts.get("\0")));
        List<Map<String, Object>> teamBreakdown = new ArrayList<>();
        for (var t : teams) teamBreakdown.add(Db.row("id", t.get("id"), "name", t.get("name"), "departmentId", t.get("departmentId"), "count", teamCounts.getOrDefault(t.get("id"), 0)));
        teamBreakdown.sort(Comparator.comparing((Map<String, Object> m) -> -(Integer) m.get("count")).thenComparing(m -> (String) m.get("name")));
        if (teamCounts.getOrDefault("\0", 0) > 0) teamBreakdown.add(Db.row("id", null, "name", "Unassigned", "departmentId", dept, "count", teamCounts.get("\0")));

        List<Map<String, Object>> engagement = new ArrayList<>();
        for (var pu : pulses) {
            List<Integer> s = scores.getOrDefault((String) pu.get("id"), List.of());
            if (s.size() < ((Number) pu.get("minimumResponses")).intValue() || s.isEmpty()) continue;
            double avg = s.stream().mapToInt(Integer::intValue).sum() / (double) s.size();
            engagement.add(Db.row("pulseId", pu.get("id"), "title", pu.get("title"), "date", ((Instant) pu.get("closesAt")).atZone(ZoneId.of(tz)).toLocalDate().toString(),
                    "responseCount", s.size(), "averageScore", Math.round(avg * 100) / 100.0));
        }
        engagement.sort(Comparator.comparing(m -> (String) m.get("date")));

        TreeMap<String, int[]> att = new TreeMap<>();
        for (var r : attendance) {
            int[] pt = att.computeIfAbsent(day(r.get("workDate")).toString(), k -> new int[2]);
            pt[0]++;
            if (r.get("checkOutAt") != null) pt[1]++;
        }
        List<Map<String, Object>> attTrend = new ArrayList<>();
        att.forEach((d, v) -> attTrend.add(Db.row("date", d, "records", v[0], "completed", v[1])));
        TreeMap<String, double[]> lv = new TreeMap<>();
        for (var r : leave) {
            double[] pt = lv.computeIfAbsent(day(r.get("startDate")).toString(), k -> new double[3]);
            double dd = ((Number) r.get("days")).doubleValue();
            pt[0]++;
            if ("APPROVED".equals(String.valueOf(r.get("status")))) pt[1] += dd;
            if ("PENDING".equals(String.valueOf(r.get("status")))) pt[2] += dd;
        }
        List<Map<String, Object>> leaveTrend = new ArrayList<>();
        lv.forEach((d, v) -> leaveTrend.add(Db.row("date", d, "requests", (int) v[0], "approvedDays", v[1], "pendingDays", v[2])));
        TreeMap<String, double[]> perf = new TreeMap<>();
        for (var r : reviews) {
            if (r.get("completedAt") == null) continue;
            double[] pt = perf.computeIfAbsent(((Instant) r.get("completedAt")).atZone(ZoneId.of(tz)).toLocalDate().toString(), k -> new double[3]);
            pt[0]++;
            if (r.get("rating") != null) {
                pt[1]++;
                pt[2] += ((Number) r.get("rating")).doubleValue();
            }
        }
        List<Map<String, Object>> perfTrend = new ArrayList<>();
        perf.forEach((d, v) -> perfTrend.add(Db.row("date", d, "completedReviews", (int) v[0], "ratedReviews", (int) v[1], "averageRating", v[1] > 0 ? Math.round(v[2] / v[1] * 100) / 100.0 : null)));

        int[] goalStates = new int[4]; // NOT_STARTED, IN_PROGRESS, AT_RISK, COMPLETED
        int unfinished = 0;
        int progressTotal = 0;
        for (var g : goals) {
            int progress = ((Number) g.get("progress")).intValue();
            LocalDate target = day(g.get("targetDate"));
            int idx = progress >= 100 ? 3 : target.isBefore(today) ? 2 : progress <= 0 ? 0 : 1;
            goalStates[idx]++;
            if (progress < 100) {
                unfinished++;
                progressTotal += progress;
            }
        }
        Map<String, Object> metrics = new LinkedHashMap<>();
        metrics.put("headcount", employees.size());
        metrics.put("active", activeCount);
        metrics.put("openRoles", openings);
        metrics.put("activeCandidates", candidates);
        metrics.put("pendingLeave", pendingLeave);
        metrics.put("leaveRequestsInRange", leave.size());
        metrics.put("activeGoals", unfinished);
        metrics.put("goalsNotStarted", goalStates[0]);
        metrics.put("goalsInProgress", goalStates[1]);
        metrics.put("goalsAtRisk", goalStates[2]);
        metrics.put("goalsCompleted", goalStates[3]);
        metrics.put("averageGoalProgress", unfinished > 0 ? Math.round(progressTotal / (double) unfinished) : 0);
        metrics.put("overdueReviews", overdueReviews);
        metrics.put("completedReviewsInRange", reviews.size());
        metrics.put("attendanceRecordsInRange", attendance.size());
        metrics.put("engagementResponsesInRange", engagement.stream().mapToInt(m -> (Integer) m.get("responseCount")).sum());
        metrics.put("payrollNet", payrollNet);
        metrics.put("payrollRecords", payrollRecords);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("generatedAt", Instant.now().toString());
        out.put("timezone", tz);
        out.put("scope", dept != null ? departments.stream().filter(d -> dept.equals(d.get("id"))).map(d -> (String) d.get("name")).findFirst().orElse("Assigned department") : "Whole organization");
        out.put("range", Db.row("from", from.toString(), "to", to.toString(), "days", days));
        out.put("metrics", metrics);
        out.put("departments", deptBreakdown);
        out.put("teams", teamBreakdown);
        out.put("trends", Db.row("attendance", attTrend, "leave", leaveTrend, "engagement", engagement, "performance", perfTrend));
        out.put("methodology", Db.row(
                "headcount", "Employee records counts every stored employment record in scope, including future starters and leavers. Headcount is the active workforce: ACTIVE and LEAVE OF ABSENCE records only, and department/team distributions use the same definition.",
                "attendance", "Groups stored attendance entries by work date; completed means a check-out timestamp exists.",
                "leave", "Groups stored leave requests by start date and sums their recorded approved or pending day values.",
                "engagement", "Shows a pulse average on its close date, only after the pulse has closed, using all of its responses in scope and only when they meet its anonymity threshold. Pulses still collecting responses are not shown.",
                "performance", "Goal states derive from persisted progress and due dates; goal progress averages unfinished goals. Review trends use completed reviews and average only persisted ratings.",
                "recruitment", "Open roles count open job openings. Active candidates count distinct candidates with a non-final application and expose no candidate identity."));
        out.put("audit", audit);
        return out;
    }

    /* ---------------- explainable insights ---------------- */

    private record Candidate(String type, String severity, String explanation, Map<String, Object> evidence) {
    }

    private static double round1(double v) {
        return Math.round(v * 10) / 10.0;
    }

    private static double round2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    private static String num(double v) {
        return v == Math.floor(v) ? String.valueOf((long) v) : String.valueOf(v);
    }

    private static Map<String, Object> evidence(String rule, String from, String to, Map<String, Object> metrics, List<Map<String, Object>> refs) {
        return Db.row("rule", rule, "window", Db.row("from", from, "to", to), "metrics", metrics, "references", refs);
    }

    private static Map<String, Object> ref(String type, Object id) {
        return Db.row("type", type, "id", id);
    }
    public Map<String, Object> headcount(AuthContext auth, String from, String to) {
        access(auth);
        return history.headcount(auth, from, to);
    }

    public Map<String, Object> joinsExits(AuthContext auth, String from, String to) {
        access(auth);
        return history.joinsExits(auth, from, to);
    }

    public Map<String, Object> movements(AuthContext auth, String from, String to) {
        access(auth);
        return history.movements(auth, from, to);
    }

    public Map<String, Object> summaryRoute(String from, String to) {
        return summary(CurrentUser.require(), from, to);
    }

    @SuppressWarnings("unchecked")
    public ResponseEntity<byte[]> report(String from, String to) {
        Map<String, Object> data = summary(CurrentUser.require(), from, to);
        List<List<String>> rows = new ArrayList<>();
        rows.add(List.of("Metric", "Value"));
        ((Map<String, Object>) data.get("metrics")).forEach((k, v) -> rows.add(List.of(k, String.valueOf(v))));
        rows.add(List.of());
        rows.add(List.of("Department", "Headcount"));
        for (var d : (List<Map<String, Object>>) data.get("departments")) rows.add(List.of(String.valueOf(d.get("name")), String.valueOf(d.get("count"))));
        rows.add(List.of());
        rows.add(List.of("Team", "Headcount"));
        for (var t : (List<Map<String, Object>>) data.get("teams")) rows.add(List.of(String.valueOf(t.get("name")), String.valueOf(t.get("count"))));
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < rows.size(); i++) {
            if (i > 0) sb.append("\r\n");
            List<String> row = rows.get(i);
            for (int j = 0; j < row.size(); j++) {
                if (j > 0) sb.append(',');
                sb.append('"').append(row.get(j).replace("\"", "\"\"")).append('"');
            }
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=utf-8")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"citisphere-workforce-" + LocalDate.now(ZoneOffset.UTC) + ".csv\"")
                .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    @SuppressWarnings("unchecked")
    @Transactional
    public Map<String, Object> explainable(AuthContext auth) {
        Access.Scope a = access(auth);
        String org = a.organizationId();
        Instant now = Instant.now();
        String tz = timezone(org);
        LocalDate today = now.atZone(ZoneId.of(tz)).toLocalDate();
        LocalDate sixty = today.minusDays(59);
        LocalDate currentStart = today.minusDays(29);
        LocalDate reviewStart = today.minusDays(89);
        String rangeFrom = sixty.toString();
        String rangeTo = today.toString();
        String dept = a.kind() == Access.Kind.DEPARTMENT ? a.departmentId() : null;
        var p = Db.params("org", org, "dept", dept, "sixty", sixty, "today", today, "reviewStart", reviewStart, "iFrom", startOf(sixty, tz), "iTo", endOf(today, tz));
        String inEmployees = "e.\"organizationId\" = :org" + (dept != null ? " AND e.\"departmentId\" = :dept" : "");

        Map<String, Object> headcount = history.headcount(auth, rangeFrom, rangeTo);
        Map<String, Object> joinsExits = history.joinsExits(auth, rangeFrom, rangeTo);
        var leave = db.rows("SELECT r.\"id\", r.\"startDate\", r.\"days\" FROM \"LeaveRequest\" r JOIN \"Employee\" e ON e.\"id\" = r.\"employeeId\" WHERE r.\"organizationId\" = :org AND " + inEmployees
                + " AND r.\"status\" = 'APPROVED' AND r.\"startDate\" >= :sixty AND r.\"startDate\" <= :today", p);
        var pulses = db.rows("""
                SELECT pu."id", pu."title", pu."closesAt", pu."minimumResponses" FROM "EngagementPulse" pu
                WHERE pu."organizationId" = :org AND pu."status" = 'CLOSED' AND pu."closesAt" >= :iFrom AND pu."closesAt" <= :iTo
                AND EXISTS (SELECT 1 FROM "EngagementResponse" r WHERE r."pulseId" = pu."id"
                """ + (dept != null ? " AND r.\"departmentId\" = :dept" : "") + ") ORDER BY pu.\"closesAt\" ASC", p);
        Map<String, List<Integer>> scores = new HashMap<>();
        if (!pulses.isEmpty()) {
            List<Object> ids = new ArrayList<>();
            for (var pu : pulses) ids.add(pu.get("id"));
            for (var r : db.rows("SELECT \"pulseId\",\"score\" FROM \"EngagementResponse\" WHERE \"pulseId\" IN (:ids)" + (dept != null ? " AND \"departmentId\" = :dept" : ""), Db.params("ids", ids, "dept", dept))) {
                scores.computeIfAbsent((String) r.get("pulseId"), k -> new ArrayList<>()).add(((Number) r.get("score")).intValue());
            }
        }
        var reviews = db.rows("SELECT v.\"id\", v.\"status\" FROM \"PerformanceReview\" v JOIN \"Employee\" e ON e.\"id\" = v.\"employeeId\" WHERE v.\"organizationId\" = :org AND " + inEmployees
                + " AND v.\"dueDate\" >= :reviewStart AND v.\"dueDate\" <= :today", p);
        var openings = db.rows("""
                SELECT j."id", (SELECT count(*) FROM "JobApplication" a WHERE a."jobOpeningId" = j."id" AND a."stage" NOT IN ('HIRED','REJECTED')) AS "live"
                FROM "JobOpening" j WHERE j."organizationId" = :org AND j."status" = 'OPEN'""" + (dept != null ? " AND j.\"departmentId\" = :dept" : ""), p);

        List<Candidate> candidates = new ArrayList<>();
        List<Map<String, Object>> points = (List<Map<String, Object>>) headcount.get("points");
        Map<String, Object> hcRange = (Map<String, Object>) headcount.get("range");
        if (Boolean.TRUE.equals(hcRange.get("complete")) && !points.isEmpty() && ((Number) points.get(0).get("headcount")).intValue() > 0) {
            Map<String, Object> first = points.get(0);
            Map<String, Object> last = points.get(points.size() - 1);
            int start = ((Number) first.get("headcount")).intValue();
            int end = ((Number) last.get("headcount")).intValue();
            int decline = start - end;
            double rate = round1(decline / (double) start * 100);
            if (decline >= 2 && rate >= 5) {
                candidates.add(new Candidate("HEADCOUNT_DECLINE", rate >= 15 ? "HIGH" : "MEDIUM",
                        "Active headcount declined from " + start + " to " + end + " (" + num(rate) + "%) between " + first.get("date") + " and " + last.get("date") + ". The rule opens when the decline is at least 2 people and 5%.",
                        evidence("End-of-period active headcount is at least 2 people and 5% below the start-of-period headcount.", rangeFrom, rangeTo,
                                Db.row("startingHeadcount", start, "endingHeadcount", end, "decline", decline, "declinePercent", rate, "historyComplete", true), List.of())));
            }
        }
        int previousExits = 0;
        int currentExits = 0;
        for (var pt : (List<Map<String, Object>>) joinsExits.get("points")) {
            if (((String) pt.get("date")).compareTo(currentStart.toString()) >= 0) currentExits += ((Number) pt.get("exits")).intValue();
            else previousExits += ((Number) pt.get("exits")).intValue();
        }
        if (Boolean.TRUE.equals(((Map<String, Object>) joinsExits.get("range")).get("complete")) && currentExits >= 2 && currentExits >= previousExits + 1 && (previousExits == 0 || currentExits >= previousExits * 1.5)) {
            candidates.add(new Candidate("INCREASING_EXITS", currentExits >= 4 && (previousExits == 0 || currentExits >= previousExits * 2) ? "HIGH" : "MEDIUM",
                    currentExits + " exits were recorded in the latest 30 days versus " + previousExits + " in the preceding 30 days. The rule requires at least 2 recent exits, an increase of at least 1, and a 50% increase when a prior-period baseline exists.",
                    evidence("Latest 30-day exits are at least 2, exceed the prior period by at least 1, and are at least 50% higher when the prior period is non-zero.", rangeFrom, rangeTo,
                            Db.row("previous30DayExits", previousExits, "latest30DayExits", currentExits), List.of())));
        }
        double previousLeave = 0;
        double currentLeave = 0;
        List<Map<String, Object>> leaveRefs = new ArrayList<>();
        for (var r : leave) {
            double d = ((Number) r.get("days")).doubleValue();
            if (day(r.get("startDate")).isBefore(currentStart)) previousLeave += d;
            else currentLeave += d;
            leaveRefs.add(ref("LeaveRequest", r.get("id")));
        }
        if (currentLeave >= 5 && currentLeave >= previousLeave + 2 && (previousLeave == 0 || currentLeave >= previousLeave * 1.5)) {
            candidates.add(new Candidate("HIGH_LEAVE_ACTIVITY", currentLeave >= 10 && (previousLeave == 0 || currentLeave >= previousLeave * 2) ? "HIGH" : "MEDIUM",
                    num(currentLeave) + " approved leave days start in the latest 30 days versus " + num(previousLeave) + " in the preceding 30 days. The rule opens at 5 days when activity rises by at least 2 days and 50% over a non-zero baseline.",
                    evidence("Latest 30-day approved leave is at least 5 days, at least 2 days above the prior period, and at least 50% higher when the prior period is non-zero.", rangeFrom, rangeTo,
                            Db.row("previous30DayApprovedDays", previousLeave, "latest30DayApprovedDays", currentLeave), leaveRefs)));
        }
        record Qualified(Map<String, Object> pulse, double average, int responses) {
        }
        List<Qualified> qualified = new ArrayList<>();
        for (var pu : pulses) {
            List<Integer> s = scores.getOrDefault((String) pu.get("id"), List.of());
            if (s.size() >= ((Number) pu.get("minimumResponses")).intValue() && !s.isEmpty()) {
                qualified.add(new Qualified(pu, round2(s.stream().mapToInt(Integer::intValue).sum() / (double) s.size()), s.size()));
            }
        }
        if (qualified.size() >= 2) {
            Qualified prev = qualified.get(qualified.size() - 2);
            Qualified cur = qualified.get(qualified.size() - 1);
            double decline = round2(prev.average() - cur.average());
            if (decline >= 0.5) {
                candidates.add(new Candidate("DECLINING_ENGAGEMENT", decline >= 1 ? "HIGH" : "MEDIUM",
                        "Protected engagement average declined from " + num(prev.average()) + "/5 in “" + prev.pulse().get("title") + "” to " + num(cur.average()) + "/5 in “" + cur.pulse().get("title")
                                + "”, a decrease of " + num(decline) + ". Both pulses met their configured anonymity thresholds.",
                        evidence("The latest two anonymity-qualified pulse averages differ by at least 0.5 points downward on the 1–5 scale.",
                                ((Instant) prev.pulse().get("closesAt")).atZone(ZoneOffset.UTC).toLocalDate().toString(), ((Instant) cur.pulse().get("closesAt")).atZone(ZoneOffset.UTC).toLocalDate().toString(),
                                Db.row("previousAverage", prev.average(), "latestAverage", cur.average(), "decline", decline, "previousResponses", prev.responses(), "latestResponses", cur.responses()),
                                List.of(ref("EngagementPulse", prev.pulse().get("id")), ref("EngagementPulse", cur.pulse().get("id"))))));
            }
        }
        long completed = reviews.stream().filter(r -> "COMPLETE".equals(String.valueOf(r.get("status")))).count();
        double completionRate = reviews.isEmpty() ? 100 : round1(completed / (double) reviews.size() * 100);
        if (reviews.size() >= 3 && completionRate < 70) {
            List<Map<String, Object>> refs = new ArrayList<>();
            for (var r : reviews) refs.add(ref("PerformanceReview", r.get("id")));
            candidates.add(new Candidate("LOW_REVIEW_COMPLETION", completionRate < 40 ? "HIGH" : "MEDIUM",
                    completed + " of " + reviews.size() + " reviews due in the last 90 days are complete (" + num(completionRate) + "%). The rule opens when at least 3 reviews are due and completion is below 70%.",
                    evidence("At least 3 reviews were due in the last 90 days and fewer than 70% are complete.", reviewStart.toString(), rangeTo,
                            Db.row("reviewsDue", reviews.size(), "reviewsCompleted", completed, "completionPercent", completionRate), refs)));
        }
        List<Map<String, Object>> uncovered = openings.stream().filter(o -> ((Number) o.get("live")).intValue() == 0).toList();
        if (!uncovered.isEmpty()) {
            List<Map<String, Object>> refs = new ArrayList<>();
            for (var o : uncovered) refs.add(ref("JobOpening", o.get("id")));
            int n = uncovered.size();
            candidates.add(new Candidate("HIRING_GAP", n >= 3 ? "HIGH" : "MEDIUM",
                    n + " open role" + (n == 1 ? "" : "s") + " currently " + (n == 1 ? "has" : "have") + " no active candidates. This is a pipeline coverage indicator, not a hiring recommendation.",
                    evidence("An open job has no applications outside the HIRED or REJECTED stages.", rangeTo, rangeTo,
                            Db.row("openRoles", openings.size(), "openRolesWithoutActiveCandidates", n), refs)));
        }

        String scopeKey = dept != null ? dept : "organization";
        List<String> active = new ArrayList<>();
        for (Candidate c : candidates) {
            String fingerprint = org + ":" + scopeKey + ":" + c.type();
            active.add(fingerprint);
            var previous = db.one("SELECT \"id\",\"status\" FROM \"WorkforceInsight\" WHERE \"fingerprint\" = :f", Db.params("f", fingerprint));
            if (previous.isPresent() && "RESOLVED".equals(String.valueOf(previous.get().get("status")))) {
                db.update("UPDATE \"WorkforceInsight\" SET \"fingerprint\" = :f, \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("f", fingerprint + ":resolved:" + previous.get().get("id"), "id", previous.get().get("id")));
            }
            db.update("""
                    INSERT INTO "WorkforceInsight" ("id","organizationId","departmentId","teamId","fingerprint","type","severity","status","explanation","evidence","detectedAt","updatedAt")
                    VALUES (:id,:org,:dept,NULL,:f,CAST(:type AS "WorkforceInsightType"),CAST(:sev AS "WorkforceInsightSeverity"),'OPEN',:expl,CAST(:ev AS jsonb),:now,now())
                    ON CONFLICT ("fingerprint") DO UPDATE SET "severity" = CAST(:sev AS "WorkforceInsightSeverity"), "status" = 'OPEN', "explanation" = :expl,
                    "evidence" = CAST(:ev AS jsonb), "resolvedAt" = NULL, "updatedAt" = now()
                    """, Db.params("id", Ids.newId(), "org", org, "dept", dept, "f", fingerprint, "type", c.type(), "sev", c.severity(), "expl", c.explanation(),
                    "ev", mapper.valueToTree(c.evidence()).toString(), "now", now));
        }
        var stale = db.rows("SELECT \"id\",\"fingerprint\" FROM \"WorkforceInsight\" WHERE \"organizationId\" = :org AND \"departmentId\" " + (dept != null ? "= :dept" : "IS NULL")
                + " AND \"teamId\" IS NULL AND \"status\" = 'OPEN'" + (active.isEmpty() ? "" : " AND \"fingerprint\" NOT IN (:active)"), Db.params("org", org, "dept", dept, "active", active));
        for (var s : stale) {
            db.update("UPDATE \"WorkforceInsight\" SET \"status\" = 'RESOLVED', \"resolvedAt\" = :now, \"fingerprint\" = :f, \"updatedAt\" = now() WHERE \"id\" = :id",
                    Db.params("now", now, "f", s.get("fingerprint") + ":resolved:" + s.get("id"), "id", s.get("id")));
        }
        List<Map<String, Object>> rows = new ArrayList<>(db.rows("SELECT * FROM \"WorkforceInsight\" WHERE \"organizationId\" = :org AND \"departmentId\" " + (dept != null ? "= :dept" : "IS NULL"), Db.params("org", org, "dept", dept)));
        Map<String, Integer> order = Map.of("HIGH", 0, "MEDIUM", 1, "LOW", 2);
        rows.sort(Comparator.comparing((Map<String, Object> r) -> "OPEN".equals(String.valueOf(r.get("status"))) ? 0 : 1)
                .thenComparing(r -> order.getOrDefault(String.valueOf(r.get("severity")), 3))
                .thenComparing(r -> (Instant) r.get("detectedAt"), Comparator.reverseOrder()));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("generatedAt", now.toString());
        out.put("scope", a.kind().name());
        out.put("methodology", "Deterministic rules evaluate governed workforce records. Insights explain observed conditions and never make employment decisions.");
        out.put("insights", rows);
        return out;
    }
}
