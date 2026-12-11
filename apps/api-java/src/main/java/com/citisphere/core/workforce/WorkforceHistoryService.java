package com.citisphere.core.workforce;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;

/** Headcount, joins/exits and movements from effective-dated workforce facts. */
@Service
public class WorkforceHistoryService {

    /** Organization scope (departmentId null) or a single department. */
    public record HistoryAccess(String organizationId, String departmentId) {
        boolean department() {
            return departmentId != null;
        }
    }

    private record Range(LocalDate from, LocalDate to, String timezone, Instant instantFrom, Instant instantThrough) {
    }

    private record Fact(String employeeId, String eventType, Instant effectiveAt, Boolean active, String departmentId, String previousDepartmentId,
            String teamId, String previousTeamId) {
    }

    private record Coverage(LocalDate coverageFrom, LocalDate from, boolean complete) {
    }

    private final Db db;

    public WorkforceHistoryService(Db db) {
        this.db = db;
    }

    private Range range(String organizationId, String fromInput, String toInput) {
        String tz = db.one("SELECT \"timezone\" FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", organizationId)).map(m -> (String) m.get("timezone"))
                .orElseThrow(() -> ApiException.badRequest("Organization not found"));
        ZoneId zone;
        try {
            zone = ZoneId.of(tz);
        } catch (java.time.DateTimeException e) {
            throw ApiException.badRequest("The organization timezone is not configured correctly");
        }
        LocalDate to;
        LocalDate from;
        try {
            to = toInput != null && !toInput.isEmpty() ? LocalDate.parse(toInput.substring(0, Math.min(10, toInput.length()))) : Instant.now().atZone(zone).toLocalDate();
            from = fromInput != null && !fromInput.isEmpty() ? LocalDate.parse(fromInput.substring(0, Math.min(10, fromInput.length()))) : to.minusDays(29);
        } catch (java.time.format.DateTimeParseException e) {
            throw ApiException.badRequest("The workforce history date range is invalid");
        }
        if (from.isAfter(to)) throw ApiException.badRequest("The workforce history date range is invalid");
        if (ChronoUnit.DAYS.between(from, to) + 1 > 366) throw ApiException.badRequest("Workforce history supports a maximum range of 366 days");
        return new Range(from, to, tz, from.atStartOfDay(zone).toInstant(), to.atTime(LocalTime.of(23, 59, 59, 999_000_000)).atZone(zone).toInstant());
    }

    private static Instant endOfDay(LocalDate day, String tz) {
        return day.atTime(LocalTime.of(23, 59, 59, 999_000_000)).atZone(ZoneId.of(tz)).toInstant();
    }

    private HistoryAccess access(AuthContext auth, String departmentId) {
        Access.Scope s = Access.resolve(auth, EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
        if (departmentId == null) return new HistoryAccess(s.organizationId(), s.kind() == Access.Kind.DEPARTMENT ? s.departmentId() : null);
        if (s.kind() == Access.Kind.DEPARTMENT && !s.departmentId().equals(departmentId)) throw ApiException.forbidden("Department is outside the authorized scope");
        return new HistoryAccess(s.organizationId(), departmentId);
    }

    private static Fact fact(Map<String, Object> r) {
        return new Fact((String) r.get("employeeId"), String.valueOf(r.get("eventType")), (Instant) r.get("effectiveAt"), (Boolean) r.get("active"),
                (String) r.get("departmentId"), (String) r.get("previousDepartmentId"), (String) r.get("teamId"), (String) r.get("previousTeamId"));
    }

    private record Scoped(List<Fact> facts, List<Fact> coverageFacts) {
    }

    private Scoped scoped(HistoryAccess access, Instant through) {
        var p = Db.params("org", access.organizationId(), "dept", access.departmentId(), "through", java.sql.Timestamp.from(through));
        String employeeFilter = access.department()
                ? " AND \"employeeId\" IN (SELECT DISTINCT \"employeeId\" FROM \"EmployeeWorkforceFact\" WHERE \"organizationId\" = :org AND \"effectiveAt\" <= :through AND (\"departmentId\" = :dept OR \"previousDepartmentId\" = :dept))"
                : "";
        List<Fact> facts = new ArrayList<>();
        for (var r : db.rows("SELECT \"employeeId\",\"eventType\",\"effectiveAt\",\"active\",\"departmentId\",\"previousDepartmentId\",\"teamId\",\"previousTeamId\" FROM \"EmployeeWorkforceFact\" "
                + "WHERE \"organizationId\" = :org AND \"effectiveAt\" <= :through" + employeeFilter + " ORDER BY \"employeeId\" ASC, \"effectiveAt\" ASC, \"createdAt\" ASC", p)) {
            facts.add(fact(r));
        }
        List<Fact> coverage = new ArrayList<>();
        for (var r : db.rows("SELECT \"employeeId\",\"eventType\",\"effectiveAt\",\"active\",\"departmentId\",\"previousDepartmentId\",\"teamId\",\"previousTeamId\" FROM \"EmployeeWorkforceFact\" WHERE \"organizationId\" = :org"
                + (access.department() ? " AND (\"departmentId\" = :dept OR \"previousDepartmentId\" = :dept)" : ""), p)) {
            coverage.add(fact(r));
        }
        return new Scoped(facts, coverage);
    }

    private static Coverage coverage(List<Fact> facts, LocalDate requestedFrom, String tz) {
        Long latestBaseline = null;
        Long firstActive = null;
        for (Fact f : facts) {
            long at = f.effectiveAt().toEpochMilli();
            if (f.eventType().equals("BASELINE")) latestBaseline = latestBaseline == null ? at : Math.max(latestBaseline, at);
            if (Boolean.TRUE.equals(f.active())) firstActive = firstActive == null ? at : Math.min(firstActive, at);
        }
        Long completeFrom = latestBaseline != null ? latestBaseline : firstActive;
        if (completeFrom == null) return new Coverage(null, requestedFrom, false);
        LocalDate coverageDate = Instant.ofEpochMilli(completeFrom).atZone(ZoneId.of(tz)).toLocalDate();
        return new Coverage(coverageDate, requestedFrom.isBefore(coverageDate) ? coverageDate : requestedFrom, !requestedFrom.isBefore(coverageDate));
    }

    private static Map<String, Object> meta(HistoryAccess access, Range requested, Coverage coverage, LocalDate actualFrom) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("scope", access.department() ? "DEPARTMENT" : "ORGANIZATION");
        m.put("departmentId", access.departmentId());
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("requestedFrom", requested.from().toString());
        r.put("from", actualFrom.toString());
        r.put("to", requested.to().toString());
        r.put("coverageFrom", coverage.coverageFrom() == null ? null : coverage.coverageFrom().toString());
        r.put("complete", coverage.complete());
        m.put("range", r);
        return m;
    }

    private Map<String, Object> headcountFor(HistoryAccess access, String from, String to) {
        Range requested = range(access.organizationId(), from, to);
        Scoped s = scoped(access, requested.instantThrough());
        Coverage coverage = coverage(s.coverageFacts(), requested.from(), requested.timezone());
        Map<String, List<Fact>> grouped = new LinkedHashMap<>();
        for (Fact f : s.facts()) grouped.computeIfAbsent(f.employeeId(), k -> new ArrayList<>()).add(f);
        List<Map<String, Object>> points = new ArrayList<>();
        for (LocalDate day = coverage.from(); !s.facts().isEmpty() && !day.isAfter(requested.to()); day = day.plusDays(1)) {
            Instant through = endOfDay(day, requested.timezone());
            int headcount = 0;
            int inactive = 0;
            for (List<Fact> employeeFacts : grouped.values()) {
                Fact state = null;
                for (int i = employeeFacts.size() - 1; i >= 0; i--) {
                    Fact f = employeeFacts.get(i);
                    if (!f.effectiveAt().isAfter(through) && f.active() != null) {
                        state = f;
                        break;
                    }
                }
                if (state == null || (access.department() && !access.departmentId().equals(state.departmentId()))) continue;
                if (state.active()) headcount++;
                else inactive++;
            }
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("date", day.toString());
            point.put("headcount", headcount);
            point.put("inactive", inactive);
            points.add(point);
        }
        Map<String, Object> out = new LinkedHashMap<>(meta(access, requested, coverage, coverage.from()));
        out.put("points", points);
        out.put("methodology", "Daily headcount is the number of employees whose latest effective-dated fact by the end of that date is active and inside the authorized scope.");
        return out;
    }

    public Map<String, Object> headcount(AuthContext auth, String from, String to) {
        return headcountFor(access(auth, null), from, to);
    }

    public Map<String, Object> headcountForDepartment(AuthContext auth, String departmentId, String from, String to) {
        return headcountFor(access(auth, departmentId), from, to);
    }

    public Map<String, Object> joinsExits(AuthContext auth, String from, String to) {
        HistoryAccess access = access(auth, null);
        Range requested = range(access.organizationId(), from, to);
        Scoped s = scoped(access, requested.instantThrough());
        Coverage coverage = coverage(s.coverageFacts(), requested.from(), requested.timezone());
        TreeMap<String, int[]> byDay = new TreeMap<>();
        for (Fact f : s.facts()) {
            if (f.effectiveAt().isBefore(requested.instantFrom()) || f.effectiveAt().isAfter(requested.instantThrough())) continue;
            if (access.department() && !access.departmentId().equals(f.departmentId())) continue;
            if (!f.eventType().equals("EMPLOYMENT_START") && !f.eventType().equals("EMPLOYMENT_END")) continue;
            String date = f.effectiveAt().atZone(ZoneId.of(requested.timezone())).toLocalDate().toString();
            int[] p = byDay.computeIfAbsent(date, k -> new int[2]);
            if (f.eventType().equals("EMPLOYMENT_START")) p[0]++;
            else p[1]++;
        }
        List<Map<String, Object>> points = new ArrayList<>();
        byDay.forEach((d, p) -> points.add(new LinkedHashMap<>(Db.row("date", d, "joins", p[0], "exits", p[1]))));
        Map<String, Object> out = new LinkedHashMap<>(meta(access, requested, coverage, requested.from()));
        out.put("points", points);
        out.put("methodology", "Joins count recorded employment-start facts and exits count recorded employment-end facts at their effective dates.");
        return out;
    }

    public Map<String, Object> movements(AuthContext auth, String from, String to) {
        HistoryAccess access = access(auth, null);
        Range requested = range(access.organizationId(), from, to);
        Scoped s = scoped(access, requested.instantThrough());
        Coverage coverage = coverage(s.coverageFacts(), requested.from(), requested.timezone());
        TreeMap<String, int[]> byDay = new TreeMap<>(); // deptMoves, teamMoves, inbound, outbound
        for (Fact f : s.facts()) {
            if (f.effectiveAt().isBefore(requested.instantFrom()) || f.effectiveAt().isAfter(requested.instantThrough())) continue;
            if (!f.eventType().equals("ASSIGNMENT_CHANGE")) continue;
            boolean deptMoved = !java.util.Objects.equals(f.previousDepartmentId(), f.departmentId());
            boolean teamMoved = !java.util.Objects.equals(f.previousTeamId(), f.teamId());
            boolean relevant = !access.department() || access.departmentId().equals(f.departmentId()) || access.departmentId().equals(f.previousDepartmentId());
            if (!relevant || (!deptMoved && !teamMoved)) continue;
            String date = f.effectiveAt().atZone(ZoneId.of(requested.timezone())).toLocalDate().toString();
            int[] p = byDay.computeIfAbsent(date, k -> new int[4]);
            if (deptMoved) p[0]++;
            if (teamMoved) p[1]++;
            if (access.department() && deptMoved && access.departmentId().equals(f.departmentId()) && !access.departmentId().equals(f.previousDepartmentId())) p[2]++;
            if (access.department() && deptMoved && access.departmentId().equals(f.previousDepartmentId()) && !access.departmentId().equals(f.departmentId())) p[3]++;
        }
        List<Map<String, Object>> points = new ArrayList<>();
        byDay.forEach((d, p) -> points.add(new LinkedHashMap<>(Db.row("date", d, "departmentMoves", p[0], "teamMoves", p[1], "inbound", p[2], "outbound", p[3]))));
        Map<String, Object> out = new LinkedHashMap<>(meta(access, requested, coverage, requested.from()));
        out.put("points", points);
        out.put("methodology", "Movements count recorded department or team state changes. Department-scoped results include only movements into, out of, or within the authorized department.");
        return out;
    }
}
