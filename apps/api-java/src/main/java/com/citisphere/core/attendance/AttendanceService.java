package com.citisphere.core.attendance;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.OrgTime;
import com.citisphere.core.common.Rows;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Attendance: rules and queries. */
@Service
public class AttendanceService {

    private final Db db;
    private final AuditWriter audit;
    private final OrgTime orgTime;

    public AttendanceService(Db db, AuditWriter audit, OrgTime orgTime) {
        this.db = db;
        this.audit = audit;
        this.orgTime = orgTime;
    }

    private List<Map<String, Object>> withMetrics(String org, List<Map<String, Object>> entries) {
        if (entries.isEmpty()) return entries;
        String tz;
        try {
            tz = orgTime.zone(org);
        } catch (ApiException e) {
            tz = "Asia/Kolkata";
        }
        List<Object> ids = new ArrayList<>();
        for (var e : entries) if (!ids.contains(e.get("employeeId"))) ids.add(e.get("employeeId"));
        Map<Object, Shifts.Window> shifts = new LinkedHashMap<>();
        for (var r : db.rows("SELECT e.\"id\", s.\"startMinute\", s.\"endMinute\", s.\"graceMinutes\" FROM \"Employee\" e JOIN \"WorkShift\" s ON s.\"id\" = e.\"shiftId\" WHERE e.\"organizationId\" = :org AND e.\"id\" IN (:ids)",
                Db.params("org", org, "ids", ids))) {
            shifts.put(r.get("id"), new Shifts.Window(((Number) r.get("startMinute")).intValue(), ((Number) r.get("endMinute")).intValue(), ((Number) r.get("graceMinutes")).intValue()));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var e : entries) {
            Map<String, Object> m = new LinkedHashMap<>(e);
            m.put("metrics", Shifts.metrics((Instant) e.get("checkInAt"), (Instant) e.get("checkOutAt"), shifts.get(e.get("employeeId")), tz));
            out.add(m);
        }
        return out;
    }

    /* ---------------- attendance ---------------- */

    private static LocalDate day(String v) {
        try {
            return LocalDate.parse(v.substring(0, Math.min(10, v.length())));
        } catch (RuntimeException e) {
            throw ApiException.badRequest("from and to must be valid ISO 8601 dates");
        }
    }

    private Map<String, Object> todayEntry(AuthContext auth, LocalDate date) {
        return db.one("SELECT * FROM \"AttendanceEntry\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp AND \"workDate\" = :d",
                Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "d", date)).orElse(null);
    }

    private static BigDecimal coordinate(Body in, String key, double min, double max) {
        BigDecimal v = in.decimal(key);
        if (v != null && (v.doubleValue() < min || v.doubleValue() > max)) throw ApiException.badRequest(key + " must be between " + min + " and " + max);
        return v;
    }

    public List<Map<String, Object>> attendance(AuthContext auth, String from, String to) {
        LocalDate f = from == null ? null : day(from);
        LocalDate t = to == null ? null : day(to);
        if (f != null && t != null && t.isBefore(f)) throw ApiException.badRequest("The attendance end date must follow the start date");
        if (f != null && t != null && java.time.temporal.ChronoUnit.DAYS.between(f, t) + 1 > 366) throw ApiException.badRequest("Attendance history supports a maximum range of 366 days");
        String sql = "SELECT * FROM \"AttendanceEntry\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp"
                + (f != null ? " AND \"workDate\" >= :f" : "") + (t != null ? " AND \"workDate\" <= :t" : "")
                + " ORDER BY \"workDate\" DESC" + (f == null && t == null ? " LIMIT 31" : "");
        return withMetrics(auth.organizationId(), db.rows(sql, Db.params("org", auth.organizationId(), "emp", auth.employeeId(), "f", f, "t", t)));
    }

    public Map<String, Object> today(AuthContext auth) {
        var entry = todayEntry(auth, orgTime.workDate(auth.organizationId(), Instant.now()));
        return entry == null ? null : withMetrics(auth.organizationId(), List.of(entry)).get(0);
    }

    public List<Map<String, Object>> team(AuthContext auth, String from, String to) {
        Access.requireOrganizationHr(auth);
        LocalDate today = orgTime.workDate(auth.organizationId(), Instant.now());
        LocalDate f = from == null ? today.minusDays(13) : day(from);
        LocalDate t = to == null ? today : day(to);
        if (t.isBefore(f)) throw ApiException.badRequest("The attendance end date must follow the start date");
        List<Map<String, Object>> entries = new ArrayList<>();
        for (var r : db.rows("""
                SELECT a.*, e."employeeNumber" AS "e_num", e."firstName" AS "e_first", e."lastName" AS "e_last", e."jobTitle" AS "e_title",
                       d."name" AS "e_dept", l."name" AS "e_loc"
                FROM "AttendanceEntry" a JOIN "Employee" e ON e."id" = a."employeeId" LEFT JOIN "Department" d ON d."id" = e."departmentId" LEFT JOIN "Location" l ON l."id" = e."locationId"
                WHERE a."organizationId" = :org AND a."workDate" >= :f AND a."workDate" <= :t ORDER BY a."workDate" DESC, a."checkInAt" ASC
                """, Db.params("org", auth.organizationId(), "f", f, "t", t))) {
            Map<String, Object> m = Rows.strip(r, "e_");
            m.put("employee", Db.row("id", r.get("employeeId"), "employeeNumber", r.get("e_num"), "firstName", r.get("e_first"), "lastName", r.get("e_last"),
                    "jobTitle", r.get("e_title"), "department", r.get("e_dept") == null ? null : Map.of("name", r.get("e_dept")),
                    "location", r.get("e_loc") == null ? null : Map.of("name", r.get("e_loc"))));
            entries.add(m);
        }
        List<Map<String, Object>> withM = withMetrics(auth.organizationId(), entries);
        return withM;
    }

    @Transactional
    public Map<String, Object> checkIn(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String note = in.opt("note", 300);
        BigDecimal lat = coordinate(in, "latitude", -90, 90);
        BigDecimal lon = coordinate(in, "longitude", -180, 180);
        Instant now = Instant.now();
        LocalDate date = orgTime.workDate(auth.organizationId(), now);
        if (todayEntry(auth, date) != null) throw ApiException.badRequest("Attendance has already been started today");
        if ((lat == null) != (lon == null)) throw ApiException.badRequest("Share both latitude and longitude, or neither");
        Map<String, Object> values = Db.row("organizationId", auth.organizationId(), "employeeId", auth.employeeId(), "workDate", date, "checkInAt", now,
                "status", "CHECKED_IN", "note", note == null || note.isBlank() ? null : note.trim(), "createdAt", Db.NOW, "updatedAt", Db.NOW);
        if (lat != null) {
            values.put("checkInLatitude", BigDecimal.valueOf(Shifts.roundCoordinate(lat.doubleValue())));
            values.put("checkInLongitude", BigDecimal.valueOf(Shifts.roundCoordinate(lon.doubleValue())));
        }
        String id = db.insert("AttendanceEntry", values);
        audit.record(auth.organizationId(), auth.userId(), "ATTENDANCE_CHECKED_IN", "AttendanceEntry", id, null);
        return db.byId("AttendanceEntry", id);
    }

    @Transactional
    public Map<String, Object> checkOut(AuthContext auth, JsonNode json) {
        String note = Body.of(json).opt("note", 300);
        Instant now = Instant.now();
        var entry = todayEntry(auth, orgTime.workDate(auth.organizationId(), now));
        if (entry == null) throw ApiException.badRequest("Check in before checking out");
        if (entry.get("checkOutAt") != null) throw ApiException.badRequest("Attendance has already been completed today");
        db.update("UPDATE \"AttendanceEntry\" SET \"checkOutAt\" = :t, \"status\" = 'COMPLETED', \"note\" = COALESCE(:n, \"note\"), \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("t", now, "n", note == null || note.isBlank() ? null : note.trim(), "id", entry.get("id")));
        audit.record(auth.organizationId(), auth.userId(), "ATTENDANCE_CHECKED_OUT", "AttendanceEntry", (String) entry.get("id"), null);
        return db.byId("AttendanceEntry", (String) entry.get("id"));
    }

    @Transactional
    public Map<String, Object> adjust(String id, JsonNode json) {
        AuthContext auth = Access.currentHr();
        Body in = Body.of(json);
        Instant checkIn = in.date("checkInAt", true);
        Instant checkOut = in.date("checkOutAt", true);
        String reason = in.req("reason", 500).trim();
        var entry = db.one("SELECT * FROM \"AttendanceEntry\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Attendance entry not found"));
        if (!checkOut.isAfter(checkIn)) throw ApiException.badRequest("Check-out must be later than check-in");
        db.update("UPDATE \"AttendanceEntry\" SET \"checkInAt\" = :i, \"checkOutAt\" = :o, \"status\" = 'ADJUSTED', \"note\" = :n, \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("i", checkIn, "o", checkOut, "n", reason, "id", id));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("previousCheckInAt", String.valueOf(entry.get("checkInAt")));
        meta.put("previousCheckOutAt", entry.get("checkOutAt") == null ? null : String.valueOf(entry.get("checkOutAt")));
        meta.put("checkInAt", checkIn.toString());
        meta.put("checkOutAt", checkOut.toString());
        audit.recordWithReason(auth.organizationId(), auth.userId(), "ATTENDANCE_ADJUSTED", "AttendanceEntry", id, reason, meta);
        return db.byId("AttendanceEntry", id);
    }
}
