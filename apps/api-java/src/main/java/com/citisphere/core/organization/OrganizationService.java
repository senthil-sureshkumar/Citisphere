package com.citisphere.core.organization;

import com.citisphere.core.access.Access;
import com.citisphere.core.access.Access.Kind;
import com.citisphere.core.access.Access.Scope;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Rows;
import com.citisphere.core.domain.Department;
import com.citisphere.core.domain.Location;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.Team;
import com.citisphere.core.organization.OrganizationRequests.*;
import com.citisphere.core.repository.DepartmentRepository;
import com.citisphere.core.repository.LocationRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.TeamRepository;
import com.citisphere.core.security.AuthContext;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Departments, teams and locations of an organization. */
@Service
public class OrganizationService {

    private final OrganizationRepository organizations;
    private final DepartmentRepository departments;
    private final LocationRepository locations;
    private final TeamRepository teams;
    private final NamedParameterJdbcTemplate jdbc;
    private final AuditWriter audit;
    private final Rows rows;

    public OrganizationService(OrganizationRepository organizations, DepartmentRepository departments,
            LocationRepository locations, TeamRepository teams, NamedParameterJdbcTemplate jdbc, AuditWriter audit,
            Rows rows) {
        this.organizations = organizations;
        this.departments = departments;
        this.locations = locations;
        this.teams = teams;
        this.jdbc = jdbc;
        this.audit = audit;
        this.rows = rows;
    }

    private static void ensureHr(AuthContext auth) {
        if (!Access.isOrganizationHr(auth)) throw ApiException.forbidden("Organization HR access is required");
    }

    private Organization organization(AuthContext auth) {
        return organizations.findById(auth.organizationId()).orElseThrow(() -> ApiException.notFound("Organization not found"));
    }

    private static String mask(String value) {
        if (value == null || value.isEmpty()) return null;
        int hidden = Math.max(0, value.length() - 4);
        return "•".repeat(hidden) + value.substring(Math.max(0, value.length() - 4));
    }

    public Map<String, Object> settings(AuthContext auth) {
        Organization o = organization(auth);
        boolean hr = Access.isOrganizationHr(auth);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", o.getId());
        out.put("name", o.getName());
        out.put("slug", o.getSlug());
        out.put("timezone", o.getTimezone());
        out.put("locale", o.getLocale());
        out.put("currency", o.getCurrency());
        out.put("primaryColor", o.getPrimaryColor());
        out.put("status", o.getStatus());
        out.put("createdAt", o.getCreatedAt());
        out.put("legalName", o.getLegalName());
        out.put("registeredState", o.getRegisteredState());
        out.put("corporateIdentityNumber", hr ? o.getCorporateIdentityNumber() : mask(o.getCorporateIdentityNumber()));
        out.put("panNumber", hr ? o.getPanNumber() : mask(o.getPanNumber()));
        out.put("tanNumber", hr ? o.getTanNumber() : mask(o.getTanNumber()));
        out.put("providentFundCode", hr ? o.getProvidentFundCode() : mask(o.getProvidentFundCode()));
        out.put("esicEmployerCode", hr ? o.getEsicEmployerCode() : mask(o.getEsicEmployerCode()));
        return out;
    }

    public Map<String, Object> branding(AuthContext auth) {
        Organization o = organization(auth);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", o.getName());
        out.put("primaryColor", o.getPrimaryColor());
        return out;
    }

    private static String clean(String value) {
        if (value == null) return null;
        String trimmed = value.trim().toUpperCase();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @Transactional
    public Organization updateSettings(AuthContext auth, UpdateSettings in) {
        ensureHr(auth);
        Organization o = organization(auth);
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("name", o.getName());
        before.put("timezone", o.getTimezone());
        before.put("locale", o.getLocale());
        before.put("currency", o.getCurrency());
        before.put("primaryColor", o.getPrimaryColor());
        o.setName(in.name().trim());
        o.setTimezone(in.timezone().trim());
        o.setLocale(in.locale());
        o.setCurrency(in.currency());
        o.setPrimaryColor(in.primaryColor().toUpperCase());
        o.setLegalName(trimOrNull(in.legalName()));
        o.setRegisteredState(trimOrNull(in.registeredState()));
        o.setCorporateIdentityNumber(clean(in.corporateIdentityNumber()));
        o.setPanNumber(clean(in.panNumber()));
        o.setTanNumber(clean(in.tanNumber()));
        o.setProvidentFundCode(clean(in.providentFundCode()));
        o.setEsicEmployerCode(clean(in.esicEmployerCode()));
        Organization saved = organizations.save(o);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("name", in.name());
        after.put("timezone", in.timezone());
        after.put("locale", in.locale());
        after.put("currency", in.currency());
        after.put("primaryColor", in.primaryColor());
        audit.record(auth.organizationId(), auth.userId(), "ORGANIZATION_SETTINGS_UPDATED", "Organization",
                auth.organizationId(), Map.of("before", before, "after", after));
        return saved;
    }

    /* ---------------- scope helpers shared by the count queries ---------------- */

    /** SQL predicate on alias "e" for the employees the caller may see. */
    private static String employeePredicate(Scope s, MapSqlParameterSource p) {
        p.addValue("org", s.organizationId());
        return switch (s.kind()) {
            case ORGANIZATION -> "e.\"organizationId\" = :org";
            case DEPARTMENT -> {
                p.addValue("scopeDept", s.departmentId());
                yield "e.\"organizationId\" = :org AND e.\"departmentId\" = :scopeDept";
            }
            case SELF -> {
                p.addValue("scopeEmp", s.employeeId());
                yield "e.\"organizationId\" = :org AND e.\"id\" = :scopeEmp";
            }
        };
    }

    private Map<String, Long> countMap(String sql, MapSqlParameterSource p) {
        Map<String, Long> out = new LinkedHashMap<>();
        jdbc.query(sql, p, rs -> {
            out.put(rs.getString(1), rs.getLong(2));
        });
        return out;
    }

    /* ---------------- departments ---------------- */

    public List<Map<String, Object>> departments(AuthContext auth) {
        Scope s = Access.resolve(auth);
        MapSqlParameterSource p = new MapSqlParameterSource();
        String ep = employeePredicate(s, p);
        Map<String, Long> employeeCounts = countMap(
                "SELECT e.\"departmentId\", count(*) FROM \"Employee\" e WHERE " + ep + " GROUP BY e.\"departmentId\"", p);
        MapSqlParameterSource op = new MapSqlParameterSource("org", s.organizationId());
        Map<String, Long> teamCounts = countMap(
                "SELECT \"departmentId\", count(*) FROM \"Team\" WHERE \"organizationId\" = :org GROUP BY \"departmentId\"", op);
        Map<String, Long> jobCounts = countMap(
                "SELECT \"departmentId\", count(*) FROM \"JobOpening\" WHERE \"organizationId\" = :org GROUP BY \"departmentId\"", op);
        List<Department> list = departments.findByOrganizationIdOrderByNameAsc(s.organizationId());
        List<Map<String, Object>> out = new ArrayList<>();
        for (Department d : list) {
            if (s.kind() == Kind.DEPARTMENT && !d.getId().equals(s.departmentId())) continue;
            if (s.kind() == Kind.SELF && !d.getId().equals(auth.departmentId() == null ? "__no_department__" : auth.departmentId())) continue;
            Map<String, Object> count = new LinkedHashMap<>();
            count.put("employees", employeeCounts.getOrDefault(d.getId(), 0L));
            count.put("teams", teamCounts.getOrDefault(d.getId(), 0L));
            count.put("jobOpenings", jobCounts.getOrDefault(d.getId(), 0L));
            out.add(rows.with(d, "_count", count));
        }
        return out;
    }

    @Transactional
    public Department createDepartment(AuthContext auth, CreateDepartment in) {
        ensureHr(auth);
        String code = in.code().trim().toUpperCase();
        if (exists("Department", auth.organizationId(), code)) throw ApiException.conflict("That department code is already in use");
        Department d = new Department();
        d.setOrganizationId(auth.organizationId());
        d.setCode(code);
        d.setName(in.name().trim());
        Department saved = departments.save(d);
        audit.record(auth.organizationId(), auth.userId(), "DEPARTMENT_CREATED", "Department", saved.getId(), null);
        return saved;
    }

    private boolean exists(String table, String org, String code) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM \"" + table + "\" WHERE \"organizationId\" = :org AND \"code\" = :code",
                new MapSqlParameterSource("org", org).addValue("code", code), Long.class);
        return n != null && n > 0;
    }

    private long count(String sql, String key, String value) {
        Long n = jdbc.queryForObject(sql, new MapSqlParameterSource("id", value), Long.class);
        return n == null ? 0 : n;
    }

    @Transactional
    public Department updateDepartment(AuthContext auth, String id, UpdateDepartment in) {
        ensureHr(auth);
        Department d = departments.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        String before = d.getName();
        d.setName(in.name().trim());
        Department saved = departments.save(d);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("before", before);
        meta.put("after", saved.getName());
        audit.record(auth.organizationId(), auth.userId(), "DEPARTMENT_UPDATED", "Department", id, meta);
        return saved;
    }

    @Transactional
    public Map<String, Object> deleteDepartment(AuthContext auth, String id) {
        ensureHr(auth);
        Department d = departments.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        long used = count("SELECT (SELECT count(*) FROM \"Employee\" WHERE \"departmentId\" = :id)"
                + " + (SELECT count(*) FROM \"Team\" WHERE \"departmentId\" = :id)"
                + " + (SELECT count(*) FROM \"JobOpening\" WHERE \"departmentId\" = :id)"
                + " + (SELECT count(*) FROM \"RoleAssignment\" WHERE \"departmentId\" = :id)", "id", id);
        if (used > 0) {
            throw ApiException.badRequest("Move employees, teams, jobs and scoped roles before deleting this department");
        }
        departments.delete(d);
        audit.record(auth.organizationId(), auth.userId(), "DEPARTMENT_DELETED", "Department", id, Map.of("code", d.getCode()));
        return Map.of("deleted", true);
    }

    /* ---------------- locations ---------------- */

    public List<Map<String, Object>> locations(AuthContext auth) {
        Scope s = Access.resolve(auth);
        MapSqlParameterSource p = new MapSqlParameterSource();
        String ep = employeePredicate(s, p);
        Map<String, Long> counts = countMap(
                "SELECT e.\"locationId\", count(*) FROM \"Employee\" e WHERE " + ep + " AND e.\"locationId\" IS NOT NULL GROUP BY e.\"locationId\"", p);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Location l : locations.findByOrganizationIdOrderByNameAsc(s.organizationId())) {
            long n = counts.getOrDefault(l.getId(), 0L);
            if (s.kind() != Kind.ORGANIZATION && n == 0) continue;
            out.add(rows.with(l, "_count", Map.of("employees", n)));
        }
        return out;
    }

    @Transactional
    public Location createLocation(AuthContext auth, CreateLocation in) {
        ensureHr(auth);
        String code = in.code().trim().toUpperCase();
        if (exists("Location", auth.organizationId(), code)) throw ApiException.conflict("That location code is already in use");
        Location l = new Location();
        l.setOrganizationId(auth.organizationId());
        l.setCode(code);
        l.setName(in.name().trim());
        l.setCity(in.city().trim());
        l.setCountry(in.country().trim());
        Location saved = locations.save(l);
        audit.record(auth.organizationId(), auth.userId(), "LOCATION_CREATED", "Location", saved.getId(), null);
        return saved;
    }

    @Transactional
    public Location updateLocation(AuthContext auth, String id, UpdateLocation in) {
        ensureHr(auth);
        Location l = locations.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Location not found"));
        if (in.name() != null) l.setName(in.name().trim());
        if (in.city() != null) l.setCity(in.city().trim());
        if (in.country() != null) l.setCountry(in.country().trim());
        if (in.active() != null) l.setActive(in.active());
        Location saved = locations.save(l);
        audit.record(auth.organizationId(), auth.userId(), "LOCATION_UPDATED", "Location", id, null);
        return saved;
    }

    @Transactional
    public Map<String, Object> deleteLocation(AuthContext auth, String id) {
        ensureHr(auth);
        Location l = locations.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Location not found"));
        if (count("SELECT count(*) FROM \"Employee\" WHERE \"locationId\" = :id", "id", id) > 0) {
            throw ApiException.badRequest("Move assigned employees before deleting this location");
        }
        locations.delete(l);
        audit.record(auth.organizationId(), auth.userId(), "LOCATION_DELETED", "Location", id, null);
        return Map.of("deleted", true);
    }

    /* ---------------- teams ---------------- */

    public List<Map<String, Object>> teams(AuthContext auth) {
        Scope s = Access.resolve(auth);
        MapSqlParameterSource p = new MapSqlParameterSource();
        String ep = employeePredicate(s, p);
        Map<String, Long> counts = countMap(
                "SELECT e.\"teamId\", count(*) FROM \"Employee\" e WHERE " + ep + " AND e.\"teamId\" IS NOT NULL GROUP BY e.\"teamId\"", p);
        Map<String, String> deptNames = new LinkedHashMap<>();
        departments.findByOrganizationIdOrderByNameAsc(s.organizationId()).forEach(d -> deptNames.put(d.getId(), d.getName()));
        List<Map<String, Object>> out = new ArrayList<>();
        for (Team t : teams.findByOrganizationIdOrderByNameAsc(s.organizationId())) {
            long n = counts.getOrDefault(t.getId(), 0L);
            if (s.kind() == Kind.DEPARTMENT && !t.getDepartmentId().equals(s.departmentId())) continue;
            if (s.kind() == Kind.SELF && n == 0) continue;
            Map<String, Object> row = rows.of(t);
            Map<String, Object> dept = new LinkedHashMap<>();
            dept.put("id", t.getDepartmentId());
            dept.put("name", deptNames.get(t.getDepartmentId()));
            row.put("department", dept);
            row.put("_count", Map.of("employees", n));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Team createTeam(AuthContext auth, CreateTeam in) {
        ensureHr(auth);
        departments.findByIdAndOrganizationId(in.departmentId(), auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        String code = in.code().trim().toUpperCase();
        if (exists("Team", auth.organizationId(), code)) throw ApiException.conflict("That team code is already in use");
        Team t = new Team();
        t.setOrganizationId(auth.organizationId());
        t.setDepartmentId(in.departmentId());
        t.setCode(code);
        t.setName(in.name().trim());
        Team saved = teams.save(t);
        audit.record(auth.organizationId(), auth.userId(), "TEAM_CREATED", "Team", saved.getId(), null);
        return saved;
    }

    @Transactional
    public Team updateTeam(AuthContext auth, String id, UpdateTeam in) {
        ensureHr(auth);
        Team t = teams.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        if (in.departmentId() != null) {
            departments.findByIdAndOrganizationId(in.departmentId(), auth.organizationId())
                    .orElseThrow(() -> ApiException.notFound("Department not found"));
            t.setDepartmentId(in.departmentId());
        }
        if (in.name() != null) t.setName(in.name().trim());
        if (in.active() != null) t.setActive(in.active());
        Team saved = teams.save(t);
        audit.record(auth.organizationId(), auth.userId(), "TEAM_UPDATED", "Team", id, null);
        return saved;
    }

    @Transactional
    public Map<String, Object> deleteTeam(AuthContext auth, String id) {
        ensureHr(auth);
        Team t = teams.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Team not found"));
        if (count("SELECT count(*) FROM \"Employee\" WHERE \"teamId\" = :id", "id", id) > 0) {
            throw ApiException.badRequest("Move assigned employees before deleting this team");
        }
        teams.delete(t);
        audit.record(auth.organizationId(), auth.userId(), "TEAM_DELETED", "Team", id, null);
        return Map.of("deleted", true);
    }
}
