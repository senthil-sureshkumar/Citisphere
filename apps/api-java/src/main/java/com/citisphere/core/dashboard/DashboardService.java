package com.citisphere.core.dashboard;

import com.citisphere.core.leave.LeaveBalances;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.security.AuthContext;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/** Role-shaped summary and the work-item queue. */
@Service
public class DashboardService {


    private final Db db;
    private final LeaveBalances yearly;
    private final OrganizationRepository organizations;

    public DashboardService(Db db, OrganizationRepository organizations, LeaveBalances yearly) {
        this.db = db;
        this.yearly = yearly;
        this.organizations = organizations;
    }

    private LocalDate workDate(String org) {
        String tz = organizations.findById(org).orElseThrow(() -> ApiException.badRequest("Organization not found")).getTimezone();
        try {
            return LocalDate.now(ZoneId.of(tz));
        } catch (Exception e) {
            throw ApiException.badRequest("The organization timezone is not configured correctly");
        }
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
    }

    private static AuthContext.RoleView executive(AuthContext a) {
        return a.roles().stream().filter(r -> r.role() == RoleCode.EXECUTIVE).findFirst().orElse(null);
    }

    private static String priorityForDate(Instant date, Instant now) {
        if (date == null) return "NORMAL";
        if (date.isBefore(now)) return "URGENT";
        if (date.isBefore(now.plus(Duration.ofDays(3)))) return "HIGH";
        return "NORMAL";
    }

    private static Map<String, Object> item(String id, String type, String title, String detail, Object status, String priority,
            Instant dueAt, Instant createdAt, String route, String action) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("type", type);
        m.put("title", title);
        m.put("detail", detail);
        m.put("status", status);
        m.put("priority", priority);
        m.put("dueAt", dueAt == null ? null : dueAt.toString());
        m.put("createdAt", createdAt == null ? null : createdAt.toString());
        m.put("route", route);
        m.put("action", action);
        return m;
    }

    private static String fmtDays(Object days) {
        double d = ((Number) days).doubleValue();
        String s = d == Math.floor(d) ? String.valueOf((long) d) : String.valueOf(d);
        return s + " day" + (d == 1 ? "" : "s");
    }

    private static Map<String, Object> metric(String label, String value, String detail, String tone) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("label", label);
        m.put("value", value);
        m.put("detail", detail);
        m.put("tone", tone);
        return m;
    }

    private static Map<String, Object> action(String id, String title, String detail, String href) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("title", title);
        m.put("detail", detail);
        m.put("href", href);
        return m;
    }
    public Map<String, Object> workItems(AuthContext auth) {
        boolean hr = isHr(auth);
        var exec = executive(auth);
        String role = hr ? "HR" : exec != null ? "EXECUTIVE" : "EMPLOYEE";
        boolean selfOnly = !role.equals("HR");
        Instant now = Instant.now();
        var p = Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "u", auth.userId());
        List<Map<String, Object>> items = new ArrayList<>();

        for (var r : db.rows("""
                SELECT l.*, e."firstName", e."lastName", p."name" AS "policyName" FROM "LeaveRequest" l
                JOIN "Employee" e ON e."id" = l."employeeId" JOIN "LeavePolicy" p ON p."id" = l."policyId"
                WHERE l."organizationId" = :org AND l."status" = 'PENDING'""" + (selfOnly ? " AND l.\"employeeId\" = :emp" : "")
                + " ORDER BY l.\"createdAt\" ASC LIMIT 20", p)) {
            items.add(item("leave:" + r.get("id"), "LEAVE",
                    selfOnly ? r.get("policyName") + " request" : "Review leave for " + r.get("firstName") + " " + r.get("lastName"),
                    fmtDays(r.get("days")) + " · " + r.get("reason"), r.get("status"), "NORMAL", (Instant) r.get("startDate"),
                    (Instant) r.get("createdAt"), selfOnly ? "My Leave" : "Attendance & Leave", selfOnly ? "Track request" : "Review request"));
        }
        for (var r : db.rows("""
                SELECT t.*, pl."type" AS "planType", e."firstName", e."lastName" FROM "LifecycleTask" t
                JOIN "LifecyclePlan" pl ON pl."id" = t."planId" JOIN "Employee" e ON e."id" = pl."employeeId"
                WHERE t."organizationId" = :org AND t."status" IN ('TODO','IN_PROGRESS','BLOCKED')""" + (selfOnly ? " AND t.\"assigneeUserId\" = :u" : "")
                + " ORDER BY t.\"dueAt\" ASC NULLS LAST, t.\"createdAt\" ASC LIMIT 20", p)) {
            boolean onboarding = "ONBOARDING".equals(String.valueOf(r.get("planType")));
            items.add(item("lifecycle:" + r.get("id"), String.valueOf(r.get("planType")), (String) r.get("title"),
                    r.get("firstName") + " " + r.get("lastName") + " · " + (onboarding ? "Onboarding" : "Offboarding"), r.get("status"),
                    priorityForDate((Instant) r.get("dueAt"), now), (Instant) r.get("dueAt"), (Instant) r.get("createdAt"),
                    onboarding ? "Onboarding" : "Offboarding", "Open task"));
        }
        if (!role.equals("EXECUTIVE")) {
            for (var r : db.rows("""
                    SELECT s.*, u."email", e."firstName", e."lastName" FROM "ServiceRequest" s JOIN "User" u ON u."id" = s."requesterUserId"
                    LEFT JOIN "Employee" e ON e."userId" = u."id"
                    WHERE s."organizationId" = :org AND s."status" IN ('OPEN','IN_PROGRESS','WAITING_ON_EMPLOYEE')"""
                    + (role.equals("EMPLOYEE") ? " AND s.\"requesterUserId\" = :u" : "")
                    + " ORDER BY s.\"priority\" DESC, s.\"createdAt\" ASC LIMIT 20", p)) {
                String who = r.get("firstName") != null ? r.get("firstName") + " " + r.get("lastName") : (String) r.get("email");
                items.add(item("request:" + r.get("id"), "REQUEST", (String) r.get("subject"), r.get("category") + " · " + who, r.get("status"),
                        String.valueOf(r.get("priority")), null, (Instant) r.get("createdAt"), role.equals("EMPLOYEE") ? "My Requests" : "HR Operations",
                        "WAITING_ON_EMPLOYEE".equals(String.valueOf(r.get("status"))) ? "Respond" : "Open request"));
            }
        }
        for (var r : db.rows("""
                SELECT v.*, e."firstName", e."lastName" FROM "PerformanceReview" v JOIN "Employee" e ON e."id" = v."employeeId"
                WHERE v."organizationId" = :org AND v."status" <> 'COMPLETE'""" + (selfOnly ? " AND v.\"employeeId\" = :emp" : "")
                + " ORDER BY v.\"dueDate\" ASC LIMIT 20", p)) {
            items.add(item("review:" + r.get("id"), "PERFORMANCE", r.get("cycleName") + " review",
                    r.get("firstName") + " " + r.get("lastName") + " · " + String.valueOf(r.get("status")).replace('_', ' '), r.get("status"),
                    priorityForDate((Instant) r.get("dueDate"), now), (Instant) r.get("dueDate"), (Instant) r.get("createdAt"),
                    selfOnly ? "My Performance" : "Performance", "Open review"));
        }
        if (role.equals("HR")) {
            for (var r : db.rows("""
                    SELECT a.*, c."firstName", c."lastName", j."title" AS "jobTitle" FROM "JobApplication" a
                    JOIN "Candidate" c ON c."id" = a."candidateId" JOIN "JobOpening" j ON j."id" = a."jobOpeningId"
                    WHERE a."organizationId" = :org AND a."stage" IN ('APPLIED','SCREENING','INTERVIEW','OFFER')
                    ORDER BY a."updatedAt" ASC LIMIT 20""", p)) {
                items.add(item("application:" + r.get("id"), "RECRUITMENT", r.get("firstName") + " " + r.get("lastName"),
                        r.get("jobTitle") + " · " + r.get("stage"), r.get("stage"), "OFFER".equals(String.valueOf(r.get("stage"))) ? "HIGH" : "NORMAL",
                        null, (Instant) r.get("appliedAt"), "Recruitment", "Open application"));
            }
        }
        Map<String, Integer> rank = Map.of("URGENT", 0, "HIGH", 1, "NORMAL", 2, "LOW", 3);
        items.sort(Comparator.<Map<String, Object>, Integer>comparing(m -> rank.getOrDefault((String) m.get("priority"), 2))
                .thenComparing(m -> Instant.parse((String) (m.get("dueAt") != null ? m.get("dueAt") : m.get("createdAt")))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("role", role);
        out.put("generatedAt", now.toString());
        out.put("items", items);
        return out;
    }

    public Map<String, Object> summary(AuthContext auth) {
        boolean hr = isHr(auth);
        var exec = executive(auth);
        String role = hr ? "HR" : exec != null ? "EXECUTIVE" : "EMPLOYEE";
        boolean orgWide = hr || (exec != null && exec.scope() == ScopeType.ORGANIZATION);
        String dept = exec != null && exec.scope() == ScopeType.DEPARTMENT ? exec.departmentId() : null;
        String org = auth.organizationId();
        LocalDate workDate = workDate(org);
        int year = workDate.getYear();
        yearly.ensure(org, auth.employeeId(), List.of(year));
        var p = Db.params("org", org, "emp", auth.employeeId(), "u", auth.userId(), "dept", dept, "wd", workDate, "year", year);
        // Employee table scope (alias e), and the same scope for tables joined to an employee.
        String empScope = orgWide ? "" : dept != null ? " AND e.\"departmentId\" = :dept" : " AND e.\"id\" = :emp";
        String personScope = orgWide ? "" : dept != null ? " AND e.\"departmentId\" = :dept" : " AND x.\"employeeId\" = :emp";

        long people = db.count("SELECT count(*) FROM \"Employee\" e WHERE e.\"organizationId\" = :org AND e.\"status\" = 'ACTIVE'" + empScope, p);
        long departments = db.count("SELECT count(*) FROM \"Department\" WHERE \"organizationId\" = :org" + (dept != null ? " AND \"id\" = :dept" : ""), p);
        long pending = db.count("SELECT count(*) FROM \"LeaveRequest\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"status\" = 'PENDING'" + personScope, p);
        long myPending = db.count("SELECT count(*) FROM \"LeaveRequest\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp AND \"status\" = 'PENDING'", p);
        long unread = db.count("SELECT count(*) FROM \"Notification\" WHERE \"organizationId\" = :org AND \"userId\" = :u AND \"status\" = 'UNREAD'", p);
        double available = 0;
        for (var b : db.rows("SELECT \"entitled\",\"used\",\"pending\" FROM \"LeaveBalance\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp AND \"year\" = :year", p)) {
            available += ((Number) b.get("entitled")).doubleValue() - ((Number) b.get("used")).doubleValue() - ((Number) b.get("pending")).doubleValue();
        }
        var attendance = db.one("SELECT \"checkInAt\",\"checkOutAt\" FROM \"AttendanceEntry\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp AND \"workDate\" = :wd", p);
        String lifecycleScope = orgWide ? "" : dept != null
                ? " AND EXISTS (SELECT 1 FROM \"LifecyclePlan\" pl JOIN \"Employee\" e ON e.\"id\" = pl.\"employeeId\" WHERE pl.\"id\" = t.\"planId\" AND e.\"departmentId\" = :dept)"
                : " AND t.\"assigneeUserId\" = :u";
        long lifecycle = db.count("SELECT count(*) FROM \"LifecycleTask\" t WHERE t.\"organizationId\" = :org AND t.\"status\" <> 'COMPLETE'" + lifecycleScope, p);
        long openRoles = db.count("SELECT count(*) FROM \"JobOpening\" WHERE \"organizationId\" = :org AND \"status\" = 'OPEN'" + (dept != null ? " AND \"departmentId\" = :dept" : ""), p);
        String planDept = dept != null ? " AND e.\"departmentId\" = :dept" : "";
        long onboarding = db.count("SELECT count(*) FROM \"LifecyclePlan\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"type\" = 'ONBOARDING' AND x.\"status\" IN ('NOT_STARTED','IN_PROGRESS')" + planDept, p);
        long offboarding = db.count("SELECT count(*) FROM \"LifecyclePlan\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"type\" = 'OFFBOARDING' AND x.\"status\" IN ('NOT_STARTED','IN_PROGRESS')" + planDept, p);
        long openReviews = db.count("SELECT count(*) FROM \"PerformanceReview\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"status\" <> 'COMPLETE'" + planDept, p);
        var goals = db.one("SELECT avg(\"progress\") AS \"a\", count(*) AS \"n\" FROM \"PerformanceGoal\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp AND \"status\" IN ('NOT_STARTED','IN_PROGRESS','AT_RISK')", p).orElseThrow();
        long learningMinutes = 0;
        long progressSum = 0;
        var enrollments = db.rows("SELECT n.\"progress\", c.\"durationMinutes\" FROM \"CourseEnrollment\" n JOIN \"Course\" c ON c.\"id\" = n.\"courseId\" WHERE n.\"organizationId\" = :org AND n.\"employeeId\" = :emp", p);
        for (var e : enrollments) {
            int prog = ((Number) e.get("progress")).intValue();
            learningMinutes += Math.round(((Number) e.get("durationMinutes")).doubleValue() * prog / 100.0);
            progressSum += prog;
        }
        long learningProgress = enrollments.isEmpty() ? 0 : Math.round((double) progressSum / enrollments.size());
        var latestPay = db.one("""
                SELECT r."payDate" FROM "PayrollItem" i JOIN "PayrollRun" r ON r."id" = i."payrollRunId"
                WHERE i."organizationId" = :org AND i."employeeId" = :emp AND r."status" IN ('APPROVED','PAID') ORDER BY r."payDate" DESC LIMIT 1
                """, p);
        long attendanceToday = db.count("SELECT count(*) FROM \"AttendanceEntry\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"workDate\" = :wd" + personScope, p);
        long onLeaveToday = db.count("SELECT count(*) FROM \"LeaveRequest\" x JOIN \"Employee\" e ON e.\"id\" = x.\"employeeId\" WHERE x.\"organizationId\" = :org AND x.\"status\" = 'APPROVED' AND x.\"startDate\" <= :wd AND x.\"endDate\" >= :wd" + personScope, p);
        long apps = 0, screening = 0, interviews = 0, offers = 0;
        for (var a : db.rows("SELECT a.\"stage\" FROM \"JobApplication\" a JOIN \"JobOpening\" j ON j.\"id\" = a.\"jobOpeningId\" WHERE a.\"organizationId\" = :org AND a.\"stage\" IN ('APPLIED','SCREENING','INTERVIEW','OFFER')"
                + (dept != null ? " AND j.\"departmentId\" = :dept" : ""), p)) {
            apps++;
            String stage = String.valueOf(a.get("stage"));
            if (stage.equals("SCREENING")) screening++;
            if (stage.equals("INTERVIEW")) interviews++;
            if (stage.equals("OFFER")) offers++;
        }

        Instant checkIn = attendance.map(a -> (Instant) a.get("checkInAt")).orElse(null);
        Instant checkOut = attendance.map(a -> (Instant) a.get("checkOutAt")).orElse(null);
        long workedMinutes = checkIn == null ? 0 : Math.max(0, Duration.between(checkIn, checkOut != null ? checkOut : Instant.now()).toMinutes());
        String availableText = (available == Math.floor(available) ? String.valueOf((long) available) : String.valueOf(available));
        int hour = java.time.LocalTime.now().getHour();
        String first = auth.displayName().split(" ")[0];

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("greeting", "Good " + (hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening") + ", " + first);
        out.put("role", role);
        if (role.equals("EMPLOYEE")) {
            out.put("metrics", List.of(
                    metric("Available leave", availableText + " days", "Current annual balance", "green"),
                    metric("My requests", String.valueOf(pending), "Pending decisions", "orange"),
                    metric("Today", checkOut != null ? "Complete" : checkIn != null ? "Checked in" : "Not started", unread + " unread · " + lifecycle + " lifecycle tasks", "blue")));
            out.put("actions", List.of(
                    action("request-leave", "Request leave", "Submit time away for approval", "/workspace/leave"),
                    action("profile", "Review my profile", "Confirm your employment information", "/workspace/people"),
                    action("attendance", checkIn != null ? "Review attendance" : "Check in", checkIn != null ? "View recent working records" : "Start today’s workday", "/workspace/attendance")));
        } else {
            out.put("metrics", List.of(
                    metric("Active workforce", String.valueOf(people), "Current employees", "blue"),
                    metric("Leave approvals", String.valueOf(pending), "Awaiting decision", "orange"),
                    metric("Lifecycle tasks", String.valueOf(lifecycle), unread + " unread notifications", "green")));
            out.put("actions", List.of(
                    action("approvals", "Review leave requests", pending + " request" + (pending == 1 ? "" : "s") + " waiting", "/workspace/leave"),
                    action("people", "Open people directory", people + " active employees", "/workspace/people"),
                    action("lifecycle", "Open lifecycle workflows", lifecycle + " tasks remain", "/workspace/lifecycle")));
        }
        Map<String, Object> personal = new LinkedHashMap<>();
        personal.put("attendanceStatus", checkOut != null ? "COMPLETE" : checkIn != null ? "CHECKED_IN" : "NOT_STARTED");
        personal.put("checkedInAt", checkIn == null ? null : checkIn.toString());
        personal.put("workedMinutes", workedMinutes);
        personal.put("availableLeaveDays", available);
        personal.put("pendingLeaveRequests", myPending);
        personal.put("goalProgress", goals.get("a") == null ? 0 : Math.round(((Number) goals.get("a")).doubleValue()));
        personal.put("activeGoals", goals.get("n"));
        personal.put("learningMinutes", learningMinutes);
        personal.put("learningProgress", learningProgress);
        personal.put("latestPayDate", latestPay.map(m -> ((Instant) m.get("payDate")).toString()).orElse(null));
        out.put("personal", personal);
        if (!role.equals("EMPLOYEE")) {
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("people", people);
            resp.put("departments", departments);
            resp.put("pendingApprovals", pending);
            resp.put("lifecycleTasks", lifecycle);
            resp.put("openRoles", openRoles);
            resp.put("onboardingPlans", onboarding);
            resp.put("offboardingPlans", offboarding);
            resp.put("openReviews", openReviews);
            resp.put("attendanceRecordedToday", attendanceToday);
            resp.put("onLeaveToday", onLeaveToday);
            resp.put("applications", apps);
            resp.put("screening", screening);
            resp.put("interviews", interviews);
            resp.put("offers", offers);
            out.put("responsibility", resp);
        }
        return out;
    }
}
