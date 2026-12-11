package com.citisphere.core.attendance;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Shift definitions and who works which shift. */
@Service
public class ShiftsService {


    private final Db db;
    private final AuditWriter audit;

    public ShiftsService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static AuthContext hr() {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, RoleCode.HR);
        Access.requireOrganizationHr(auth);
        return auth;
    }

    static Map<String, Object> view(Map<String, Object> s) {
        int start = ((Number) s.get("startMinute")).intValue();
        int end = ((Number) s.get("endMinute")).intValue();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.get("id"));
        m.put("name", s.get("name"));
        m.put("start", Shifts.formatClock(start));
        m.put("end", Shifts.formatClock(end));
        m.put("startMinute", start);
        m.put("endMinute", end);
        m.put("graceMinutes", s.get("graceMinutes"));
        return m;
    }

    private static Integer clock(Body in, String key, boolean required) {
        String v = in.str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " must be a 24-hour time such as " + (key.equals("start") ? "09:30" : "18:00"));
            return null;
        }
        Integer minutes = Shifts.parseClock(v);
        if (minutes == null) throw ApiException.badRequest(key + " must be a 24-hour time such as " + (key.equals("start") ? "09:30" : "18:00"));
        return minutes;
    }

    private static Integer grace(Body in) {
        Integer g = in.integer("graceMinutes");
        if (g != null && (g < 0 || g > 120)) throw ApiException.badRequest("graceMinutes must be between 0 and 120");
        return g;
    }
    public Map<String, Object> mine(AuthContext auth) {
        return db.one("""
                SELECT s.* FROM "Employee" e JOIN "WorkShift" s ON s."id" = e."shiftId" WHERE e."id" = :e AND e."organizationId" = :org
                """, Db.params("e", auth.employeeId(), "org", auth.organizationId())).map(ShiftsService::view).orElse(null);
    }

    public List<Map<String, Object>> list() {
        AuthContext auth = hr();
        List<Map<String, Object>> out = new ArrayList<>();
        for (var s : db.rows("""
                SELECT s.*, (SELECT count(*) FROM "Employee" e WHERE e."shiftId" = s."id") AS "n" FROM "WorkShift" s
                WHERE s."organizationId" = :org ORDER BY s."startMinute" ASC, s."name" ASC
                """, Db.params("org", auth.organizationId()))) {
            Map<String, Object> v = view(s);
            v.put("employeeCount", s.get("n"));
            out.add(v);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(JsonNode json) {
        AuthContext auth = hr();
        Body in = Body.of(json);
        String name = in.req("name", 60).trim();
        int start = clock(in, "start", true);
        int end = clock(in, "end", true);
        Integer g = grace(in);
        Shifts.Window w = new Shifts.Window(start, end, g == null ? 10 : g);
        String problem = Shifts.problem(w);
        if (problem != null) throw ApiException.badRequest(problem);
        if (name.isEmpty()) throw ApiException.badRequest("A shift needs a name");
        if (db.count("SELECT count(*) FROM \"WorkShift\" WHERE \"organizationId\" = :org AND lower(\"name\") = lower(:n)", Db.params("org", auth.organizationId(), "n", name)) > 0) {
            throw ApiException.conflict("A shift with this name already exists");
        }
        String id = db.insert("WorkShift", Db.row("organizationId", auth.organizationId(), "name", name, "startMinute", w.startMinute(), "endMinute", w.endMinute(),
                "graceMinutes", w.graceMinutes(), "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "SHIFT_CREATED", "WorkShift", id, Map.of("name", name));
        return view(db.one("SELECT * FROM \"WorkShift\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
    }

    @Transactional
    public Map<String, Object> update(String id, JsonNode json) {
        AuthContext auth = hr();
        Body in = Body.of(json);
        var current = db.one("SELECT * FROM \"WorkShift\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Shift not found"));
        Integer start = clock(in, "start", false);
        Integer end = clock(in, "end", false);
        Integer g = grace(in);
        Shifts.Window w = new Shifts.Window(start != null ? start : ((Number) current.get("startMinute")).intValue(),
                end != null ? end : ((Number) current.get("endMinute")).intValue(), g != null ? g : ((Number) current.get("graceMinutes")).intValue());
        String problem = Shifts.problem(w);
        if (problem != null) throw ApiException.badRequest(problem);
        String name = in.has("name") ? in.req("name", 60).trim() : (String) current.get("name");
        if (name.isEmpty()) throw ApiException.badRequest("A shift needs a name");
        if (!name.equalsIgnoreCase((String) current.get("name"))
                && db.count("SELECT count(*) FROM \"WorkShift\" WHERE \"organizationId\" = :org AND lower(\"name\") = lower(:n) AND \"id\" <> :id", Db.params("org", auth.organizationId(), "n", name, "id", id)) > 0) {
            throw ApiException.conflict("A shift with this name already exists");
        }
        db.update("UPDATE \"WorkShift\" SET \"name\" = :n, \"startMinute\" = :s, \"endMinute\" = :e, \"graceMinutes\" = :g, \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("n", name, "s", w.startMinute(), "e", w.endMinute(), "g", w.graceMinutes(), "id", id));
        audit.record(auth.organizationId(), auth.userId(), "SHIFT_UPDATED", "WorkShift", id, Map.of("name", name));
        return view(db.one("SELECT * FROM \"WorkShift\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow());
    }

    @Transactional
    public Map<String, Object> remove(String id) {
        AuthContext auth = hr();
        var current = db.one("SELECT \"name\", (SELECT count(*) FROM \"Employee\" e WHERE e.\"shiftId\" = s.\"id\") AS \"n\" FROM \"WorkShift\" s WHERE s.\"id\" = :id AND s.\"organizationId\" = :org",
                Db.params("id", id, "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Shift not found"));
        db.update("DELETE FROM \"WorkShift\" WHERE \"id\" = :id", Db.params("id", id));
        audit.record(auth.organizationId(), auth.userId(), "SHIFT_DELETED", "WorkShift", id, Db.row("name", current.get("name"), "employeesUnassigned", current.get("n")));
        return Db.row("deleted", true, "employeesUnassigned", current.get("n"));
    }

    @Transactional
    public Map<String, Object> assign(JsonNode json) {
        AuthContext auth = hr();
        Body in = Body.of(json);
        String shiftId = in.str("shiftId");
        JsonNode ids = in.raw("employeeIds");
        if (ids == null || !ids.isArray() || ids.size() < 1 || ids.size() > 200) throw ApiException.badRequest("employeeIds must contain between 1 and 200 items");
        LinkedHashSet<String> employeeIds = new LinkedHashSet<>();
        for (JsonNode n : ids) {
            if (!n.isTextual()) throw ApiException.badRequest("each value in employeeIds must be a string");
            employeeIds.add(n.asText());
        }
        String org = auth.organizationId();
        if (shiftId != null && db.count("SELECT count(*) FROM \"WorkShift\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", shiftId, "org", org)) == 0) {
            throw ApiException.notFound("Shift not found");
        }
        var p = Db.params("ids", new ArrayList<>(employeeIds), "org", org);
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" IN (:ids) AND \"organizationId\" = :org", p) != employeeIds.size()) {
            throw ApiException.badRequest("One or more employees were not found");
        }
        db.update("UPDATE \"Employee\" SET \"shiftId\" = :s, \"updatedAt\" = now() WHERE \"id\" IN (:ids) AND \"organizationId\" = :org",
                Db.params("s", shiftId, "ids", new ArrayList<>(employeeIds), "org", org));
        audit.record(org, auth.userId(), shiftId != null ? "SHIFT_ASSIGNED" : "SHIFT_UNASSIGNED", "WorkShift", shiftId != null ? shiftId : "none", Map.of("employeeCount", employeeIds.size()));
        return Db.row("updated", employeeIds.size(), "shiftId", shiftId);
    }
}
