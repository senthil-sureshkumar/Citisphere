package com.citisphere.core.people;

import com.citisphere.core.access.Access;
import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.Department;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeChange;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Team;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.repository.DepartmentRepository;
import com.citisphere.core.repository.EmployeeChangeRepository;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.LocationRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.TeamRepository;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.workforce.WorkforceFacts;
import com.citisphere.core.workforce.WorkforceFacts.State;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** People directory, employee record changes, contact and statutory details. */
@Service
public class PeopleService {

    private final Db db;
    private final EmployeeRepository employees;
    private final DepartmentRepository departments;
    private final TeamRepository teams;
    private final LocationRepository locations;
    private final OrganizationRepository organizations;
    private final EmployeeChangeRepository changes;
    private final WorkforceFacts facts;
    private final IndependentDecision independent;
    private final AuditWriter audit;
    private final ObjectMapper mapper;

    public PeopleService(Db db, EmployeeRepository employees, DepartmentRepository departments, TeamRepository teams,
            LocationRepository locations, OrganizationRepository organizations, EmployeeChangeRepository changes,
            WorkforceFacts facts, IndependentDecision independent, AuditWriter audit, ObjectMapper mapper) {
        this.db = db;
        this.employees = employees;
        this.departments = departments;
        this.teams = teams;
        this.locations = locations;
        this.organizations = organizations;
        this.changes = changes;
        this.facts = facts;
        this.independent = independent;
        this.audit = audit;
        this.mapper = mapper;
    }

    static String mask(String value, int visible) {
        if (value == null || value.isEmpty()) return null;
        int hidden = Math.max(0, value.length() - visible);
        return "•".repeat(hidden) + value.substring(Math.max(0, value.length() - visible));
    }

    private static String maskIfsc(String value) {
        return value == null || value.isEmpty() ? null : value.substring(0, Math.min(4, value.length())) + "•••••••";
    }

    /** Executives work from aggregates, so like an Employee they see only their own record here. */
    private String directoryPredicate(AuthContext auth, Db.Params p) {
        p.put("org", auth.organizationId());
        if (Access.isOrganizationHr(auth)) return "e.\"organizationId\" = :org";
        p.put("self", auth.employeeId());
        return "e.\"organizationId\" = :org AND e.\"id\" = :self";
    }

    public List<Map<String, Object>> departments(AuthContext auth) {
        Access.Scope s = Access.resolve(auth);
        String where = "\"organizationId\" = :org";
        var p = Db.params("org", s.organizationId());
        if (s.kind() == Access.Kind.DEPARTMENT) {
            where += " AND \"id\" = :dept";
            p.addValue("dept", s.departmentId());
        } else if (s.kind() == Access.Kind.SELF) {
            where += " AND \"id\" = :dept";
            p.addValue("dept", auth.departmentId() == null ? "__no_department__" : auth.departmentId());
        }
        return db.rows("SELECT * FROM \"Department\" WHERE " + where + " ORDER BY \"name\" ASC", p);
    }

    public List<Map<String, Object>> list(AuthContext auth) {
        var params = new Db.Params();
        String predicate = directoryPredicate(auth, params);
        String sql = """
                SELECT e."id", e."employeeNumber", e."firstName", e."lastName", e."workEmail", e."jobTitle", e."status",
                       e."joinedAt", d."id" AS "dId", d."name" AS "dName", l."id" AS "lId", l."name" AS "lName",
                       t."id" AS "tId", t."name" AS "tName", m."id" AS "mId", m."firstName" AS "mFirst", m."lastName" AS "mLast"
                FROM "Employee" e
                LEFT JOIN "Department" d ON d."id" = e."departmentId"
                LEFT JOIN "Location" l ON l."id" = e."locationId"
                LEFT JOIN "Team" t ON t."id" = e."teamId"
                LEFT JOIN "Employee" m ON m."id" = e."managerId"
                WHERE %s ORDER BY e."firstName" ASC, e."lastName" ASC
                """.formatted(predicate);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : db.rows(sql, params.source())) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (String k : List.of("id", "employeeNumber", "firstName", "lastName", "workEmail", "jobTitle", "status", "joinedAt")) {
                row.put(k, r.get(k));
            }
            row.put("department", r.get("dId") == null ? null : pair(r.get("dId"), r.get("dName")));
            row.put("location", r.get("lId") == null ? null : pair(r.get("lId"), r.get("lName")));
            row.put("team", r.get("tId") == null ? null : pair(r.get("tId"), r.get("tName")));
            Map<String, Object> manager = null;
            if (r.get("mId") != null) {
                manager = new LinkedHashMap<>();
                manager.put("id", r.get("mId"));
                manager.put("firstName", r.get("mFirst"));
                manager.put("lastName", r.get("mLast"));
            }
            row.put("manager", manager);
            out.add(row);
        }
        return out;
    }

    private static Map<String, Object> pair(Object id, Object name) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", name);
        return m;
    }

    private Map<String, Object> rowById(String table, Object id) {
        if (id == null) return null;
        return db.one("SELECT * FROM \"" + table + "\" WHERE \"id\" = :id", Db.params("id", id)).orElse(null);
    }

    public Map<String, Object> detail(AuthContext auth, String id) {
        var params = new Db.Params();
        String predicate = directoryPredicate(auth, params);
        params.put("id", id);
        Map<String, Object> e = db.one("SELECT e.* FROM \"Employee\" e WHERE " + predicate + " AND e.\"id\" = :id", params.source())
                .orElseThrow(() -> ApiException.notFound("Employee not found or outside your scope"));
        Map<String, Object> out = new LinkedHashMap<>(e);
        out.put("organization", db.one("SELECT \"id\", \"name\" FROM \"Organization\" WHERE \"id\" = :id",
                Db.params("id", auth.organizationId())).orElse(null));
        out.put("department", rowById("Department", e.get("departmentId")));
        out.put("location", rowById("Location", e.get("locationId")));
        out.put("team", rowById("Team", e.get("teamId")));
        out.put("profilePhoto", db.one("SELECT \"id\", \"contentType\", \"sizeBytes\", \"updatedAt\" FROM \"EmployeeProfilePhoto\" WHERE \"employeeId\" = :id",
                Db.params("id", id)).orElse(null));
        out.put("manager", e.get("managerId") == null ? null
                : db.one("SELECT \"id\", \"firstName\", \"lastName\" FROM \"Employee\" WHERE \"id\" = :id", Db.params("id", e.get("managerId"))).orElse(null));
        List<Map<String, Object>> changeRows = new ArrayList<>();
        for (Map<String, Object> c : db.rows("""
                SELECT c.*, u."email" AS "actorEmail", a."firstName" AS "actorFirst", a."lastName" AS "actorLast"
                FROM "EmployeeChange" c
                LEFT JOIN "User" u ON u."id" = c."actorUserId"
                LEFT JOIN "Employee" a ON a."userId" = u."id"
                WHERE c."employeeId" = :id ORDER BY c."effectiveAt" DESC LIMIT 30
                """, Db.params("id", id))) {
            Map<String, Object> change = new LinkedHashMap<>(c);
            String email = (String) change.remove("actorEmail");
            Object first = change.remove("actorFirst");
            Object last = change.remove("actorLast");
            if (email == null) {
                change.put("actor", null);
            } else {
                Map<String, Object> actor = new LinkedHashMap<>();
                actor.put("email", email);
                actor.put("employee", first == null ? null : Map.of("firstName", first, "lastName", last));
                change.put("actor", actor);
            }
            changeRows.add(change);
        }
        out.put("changes", changeRows);
        if (!Access.isOrganizationHr(auth) && !id.equals(auth.employeeId())) {
            for (String hidden : List.of("personalEmail", "phone", "addressLine", "city", "emergencyContactName",
                    "emergencyContactPhone", "dateOfBirth", "profilePhoto", "panNumber", "uanNumber", "esicNumber",
                    "bankAccountLast4", "bankIfsc", "taxRegime")) {
                out.remove(hidden);
            }
            List<Map<String, Object>> trimmed = new ArrayList<>();
            for (Map<String, Object> c : changeRows) {
                Map<String, Object> t = new LinkedHashMap<>();
                for (String k : List.of("id", "changeType", "effectiveAt", "createdAt")) t.put(k, c.get(k));
                trimmed.add(t);
            }
            out.put("changes", trimmed);
            return out;
        }
        out.put("panNumber", mask((String) e.get("panNumber"), 4));
        out.put("uanNumber", mask((String) e.get("uanNumber"), 4));
        out.put("esicNumber", mask((String) e.get("esicNumber"), 4));
        out.put("bankIfsc", maskIfsc((String) e.get("bankIfsc")));
        return out;
    }

    private Map<String, Object> snapshot(Employee e) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("firstName", e.getFirstName());
        s.put("lastName", e.getLastName());
        s.put("jobTitle", e.getJobTitle());
        s.put("departmentId", e.getDepartmentId());
        s.put("managerId", e.getManagerId());
        s.put("locationId", e.getLocationId());
        s.put("teamId", e.getTeamId());
        s.put("status", e.getStatus());
        s.put("personalEmail", e.getPersonalEmail());
        s.put("phone", e.getPhone());
        s.put("addressLine", e.getAddressLine());
        s.put("city", e.getCity());
        s.put("emergencyContactName", e.getEmergencyContactName());
        s.put("emergencyContactPhone", e.getEmergencyContactPhone());
        s.put("dateOfBirth", e.getDateOfBirth());
        return s;
    }

    private State state(Employee e) {
        String dept = e.getDepartmentId() == null ? null
                : departments.findById(e.getDepartmentId()).map(Department::getName).orElse(null);
        String team = e.getTeamId() == null ? null : teams.findById(e.getTeamId()).map(Team::getName).orElse(null);
        return State.of(e, dept, team);
    }

    private LocalDate organizationWorkDate(String organizationId) {
        String tz = organizations.findById(organizationId).orElseThrow(() -> ApiException.notFound("Organization not found")).getTimezone();
        try {
            return LocalDate.now(ZoneId.of(tz));
        } catch (Exception e) {
            throw ApiException.badRequest("The organization timezone is not configured correctly");
        }
    }

    /** A change dated before an already-effective fact would be silently overridden by that older snapshot. */
    private Instant chronologicalEffectiveAt(String organizationId, String employeeId, Instant requested) {
        var latest = db.one("""
                SELECT "effectiveAt" FROM "EmployeeWorkforceFact"
                WHERE "organizationId" = :org AND "employeeId" = :emp AND "effectiveAt" <= now()
                ORDER BY "effectiveAt" DESC LIMIT 1
                """, Db.params("org", organizationId, "emp", employeeId));
        if (latest.isEmpty()) return requested;
        Instant at = (Instant) latest.get().get("effectiveAt");
        if (!requested.isBefore(at)) return requested;
        LocalDate a = requested.atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate b = at.atZone(ZoneOffset.UTC).toLocalDate();
        if (a.equals(b)) return at.plusMillis(1);
        throw ApiException.badRequest("This change cannot take effect before the latest recorded workforce change on " + b);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Employee update(AuthContext auth, String id, Body in) {
        Access.requireOrganizationHr(auth);
        Employee employee = employees.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Employee not found"));
        String firstName = in.optNonEmpty("firstName", 80);
        String lastName = in.optNonEmpty("lastName", 80);
        String jobTitle = in.optNonEmpty("jobTitle", 120);
        EmployeeStatus status = in.enumVal("status", EmployeeStatus.class, false);
        Instant effectiveAt = in.date("effectiveAt", true);
        String reason = in.req("reason", 500).trim();
        if (status == EmployeeStatus.OFFBOARDED
                && effectiveAt.isAfter(organizationWorkDate(auth.organizationId()).atStartOfDay().toInstant(ZoneOffset.UTC))) {
            throw ApiException.badRequest("Offboarding cannot take effect before the organization-local effective date");
        }
        String managerId = in.str("managerId");
        if (id.equals(managerId)) throw ApiException.badRequest("An employee cannot be their own manager");
        String newDepartment = in.str("departmentId");
        if (newDepartment != null && !newDepartment.isBlank()
                && departments.findByIdAndOrganizationId(newDepartment, auth.organizationId()).isEmpty()) {
            throw ApiException.notFound("Department not found");
        }
        if (managerId != null && !managerId.isBlank()
                && employees.findByIdAndOrganizationId(managerId, auth.organizationId()).isEmpty()) {
            throw ApiException.notFound("Manager not found");
        }
        String locationId = in.str("locationId");
        if (locationId != null && !locationId.isBlank()) {
            var loc = locations.findByIdAndOrganizationId(locationId, auth.organizationId());
            if (loc.isEmpty() || !loc.get().isActive()) throw ApiException.notFound("Active location not found");
        }
        String departmentAfter = in.has("departmentId")
                ? (newDepartment == null || newDepartment.isBlank() ? null : newDepartment)
                : employee.getDepartmentId();
        String teamId = in.str("teamId");
        if (teamId != null && !teamId.isBlank()) {
            var team = teams.findByIdAndOrganizationId(teamId, auth.organizationId());
            if (team.isEmpty() || !team.get().isActive()) throw ApiException.notFound("Active team not found");
            if (!team.get().getDepartmentId().equals(departmentAfter)) {
                throw ApiException.badRequest("The selected team must belong to the employee department");
            }
        }
        Map<String, Object> before = snapshot(employee);
        EmployeeStatus statusBefore = employee.getStatus();
        State previous = state(employee);

        if (status == EmployeeStatus.OFFBOARDED && statusBefore != EmployeeStatus.OFFBOARDED && employee.getUserId() != null) {
            independent.assertHrContinuity(auth.organizationId(), employee.getUserId());
        }
        if (firstName != null) employee.setFirstName(firstName.trim());
        if (lastName != null) employee.setLastName(lastName.trim());
        if (jobTitle != null) employee.setJobTitle(jobTitle.trim());
        if (in.has("departmentId")) employee.setDepartmentId(departmentAfter);
        if (in.has("managerId")) employee.setManagerId(managerId == null || managerId.isBlank() ? null : managerId);
        if (in.has("locationId")) employee.setLocationId(locationId == null || locationId.isBlank() ? null : locationId);
        if (in.has("teamId")) {
            employee.setTeamId(teamId == null || teamId.isBlank() ? null : teamId);
        } else if (in.has("departmentId") && !java.util.Objects.equals(departmentAfter, previous.departmentId())) {
            employee.setTeamId(null);
        }
        if (status != null) employee.setStatus(status);
        Employee updated = employees.saveAndFlush(employee);
        State current = state(updated);

        String changeType = status != null && status != statusBefore ? "STATUS"
                : in.has("departmentId") || in.has("managerId") || in.has("locationId") || in.has("teamId") || in.has("jobTitle")
                        ? "ASSIGNMENT" : "PROFILE";
        EmployeeChange change = new EmployeeChange();
        change.setOrganizationId(auth.organizationId());
        change.setEmployeeId(id);
        change.setActorUserId(auth.userId());
        change.setChangeType(changeType);
        change.setReason(reason);
        change.setBefore(mapper.valueToTree(before));
        change.setAfter(mapper.valueToTree(snapshot(updated)));
        change.setEffectiveAt(effectiveAt);
        change = changes.save(change);

        boolean statusChanged = updated.getStatus() != statusBefore;
        boolean assignmentChanged = !java.util.Objects.equals(updated.getDepartmentId(), previous.departmentId())
                || !java.util.Objects.equals(updated.getTeamId(), previous.teamId());
        Instant factAt = statusChanged || assignmentChanged
                ? chronologicalEffectiveAt(auth.organizationId(), id, change.getEffectiveAt()) : change.getEffectiveAt();
        if (statusChanged) {
            facts.record(current, previous,
                    updated.getStatus() == EmployeeStatus.OFFBOARDED && statusBefore != EmployeeStatus.OFFBOARDED
                            ? WorkforceHistoryEventType.EMPLOYMENT_END : WorkforceHistoryEventType.STATUS_CHANGE,
                    factAt, "EMPLOYEE_CHANGE", "employee-change:" + change.getId() + ":status", auth.userId());
            if (updated.getStatus() == EmployeeStatus.OFFBOARDED && updated.getUserId() != null) {
                revokeAccess(auth, updated);
            }
        }
        if (assignmentChanged) {
            facts.record(current, previous, WorkforceHistoryEventType.ASSIGNMENT_CHANGE, factAt, "EMPLOYEE_CHANGE",
                    "employee-change:" + change.getId() + ":assignment", auth.userId());
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("changeType", changeType);
        meta.put("effectiveAt", in.str("effectiveAt"));
        audit.recordWithReason(auth.organizationId(), auth.userId(), "EMPLOYEE_RECORD_UPDATED", "Employee", id, reason, meta);
        return updated;
    }

    private void revokeAccess(AuthContext auth, Employee updated) {
        String userId = updated.getUserId();
        db.update("UPDATE \"User\" SET \"status\" = 'SUSPENDED', \"updatedAt\" = now() WHERE \"id\" = :u", Db.params("u", userId));
        int revoked = db.update("DELETE FROM \"Session\" WHERE \"userId\" = :u", Db.params("u", userId));
        db.update("UPDATE \"PasswordResetToken\" SET \"usedAt\" = now() WHERE \"userId\" = :u AND \"usedAt\" IS NULL", Db.params("u", userId));
        db.update("UPDATE \"OtpChallenge\" SET \"usedAt\" = now() WHERE \"userId\" = :u AND \"usedAt\" IS NULL", Db.params("u", userId));
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("employeeId", updated.getId());
        meta.put("sessionsRevoked", revoked);
        audit.record(auth.organizationId(), auth.userId(), "EMPLOYEE_ACCESS_REVOKED", "User", userId, meta);
    }

    private static String clean(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }

    @Transactional
    public Employee updateContact(AuthContext auth, String id, Body in) {
        if (!id.equals(auth.employeeId()) && !Access.isOrganizationHr(auth)) {
            throw ApiException.forbidden("You can only update your own contact information");
        }
        Employee employee = employees.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Employee not found"));
        LocalDate dob = null;
        boolean setDob = in.has("dateOfBirth");
        if (setDob && !in.isNull("dateOfBirth")) {
            Instant parsed = in.date("dateOfBirth", true);
            dob = parsed.atZone(ZoneOffset.UTC).toLocalDate();
            LocalDate today = LocalDate.now(ZoneOffset.UTC);
            if (!dob.isBefore(today) || dob.isBefore(today.minusYears(120))) {
                throw ApiException.badRequest("Date of birth must be a valid past date within the last 120 years");
            }
        }
        String personalEmail = in.email("personalEmail", false);
        String phone = in.opt("phone", 40);
        String addressLine = in.opt("addressLine", 240);
        String city = in.opt("city", 100);
        String ecName = in.opt("emergencyContactName", 120);
        String ecPhone = in.opt("emergencyContactPhone", 40);
        String reason = in.req("reason", 500).trim();
        Map<String, Object> before = snapshot(employee);
        if (setDob) employee.setDateOfBirth(dob);
        if (in.has("personalEmail")) employee.setPersonalEmail(clean(personalEmail));
        if (in.has("phone")) employee.setPhone(clean(phone));
        if (in.has("addressLine")) employee.setAddressLine(clean(addressLine));
        if (in.has("city")) employee.setCity(clean(city));
        if (in.has("emergencyContactName")) employee.setEmergencyContactName(clean(ecName));
        if (in.has("emergencyContactPhone")) employee.setEmergencyContactPhone(clean(ecPhone));
        Employee updated = employees.saveAndFlush(employee);
        EmployeeChange change = new EmployeeChange();
        change.setOrganizationId(auth.organizationId());
        change.setEmployeeId(id);
        change.setActorUserId(auth.userId());
        change.setChangeType("CONTACT");
        change.setReason(reason);
        change.setBefore(mapper.valueToTree(before));
        change.setAfter(mapper.valueToTree(snapshot(updated)));
        change.setEffectiveAt(Instant.now());
        changes.save(change);
        audit.recordWithReason(auth.organizationId(), auth.userId(), "EMPLOYEE_CONTACT_UPDATED", "Employee", id, reason, null);
        return updated;
    }

    @Transactional
    public Map<String, Object> updateStatutory(AuthContext auth, String id, Body in) {
        Access.requireOrganizationHr(auth);
        Employee employee = employees.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Employee not found"));
        String employmentType = in.oneOf("employmentType", true, "PERMANENT", "PROBATION", "CONTRACT", "CONSULTANT", "INTERN", "APPRENTICE");
        String taxRegime = in.oneOf("taxRegime", true, "NEW", "OLD");
        String pan = in.pattern("panNumber", "^[A-Z]{5}[0-9]{4}[A-Z]$", false);
        String uan = in.pattern("uanNumber", "^\\d{12}$", false);
        String esic = in.pattern("esicNumber", "^\\d{10}$", false);
        String bank = in.pattern("bankAccountLast4", "^\\d{4}$", false);
        String ifsc = in.pattern("bankIfsc", "^[A-Z]{4}0[A-Z0-9]{6}$", false);
        String reason = in.req("reason", 500).trim();
        LocalDate probation = in.localDate("probationEndDate", false);
        Map<String, Object> beforeMeta = new LinkedHashMap<>();
        beforeMeta.put("employmentType", employee.getEmploymentType());
        beforeMeta.put("probationEndDate", employee.getProbationEndDate());
        beforeMeta.put("taxRegime", employee.getTaxRegime());
        employee.setEmploymentType(employmentType);
        if (in.has("probationEndDate")) employee.setProbationEndDate(probation);
        if (in.has("panNumber")) employee.setPanNumber(clean(pan) == null ? null : pan.trim().toUpperCase());
        if (in.has("uanNumber")) employee.setUanNumber(clean(uan));
        if (in.has("esicNumber")) employee.setEsicNumber(clean(esic));
        employee.setTaxRegime(taxRegime);
        if (in.has("bankAccountLast4")) employee.setBankAccountLast4(clean(bank));
        if (in.has("bankIfsc")) employee.setBankIfsc(clean(ifsc) == null ? null : ifsc.trim().toUpperCase());
        Employee updated = employees.saveAndFlush(employee);
        Map<String, Object> afterMeta = new LinkedHashMap<>();
        afterMeta.put("employmentType", updated.getEmploymentType());
        afterMeta.put("probationEndDate", updated.getProbationEndDate());
        afterMeta.put("taxRegime", updated.getTaxRegime());
        EmployeeChange change = new EmployeeChange();
        change.setOrganizationId(auth.organizationId());
        change.setEmployeeId(id);
        change.setActorUserId(auth.userId());
        change.setChangeType("STATUTORY");
        change.setReason(reason);
        change.setBefore(mapper.valueToTree(beforeMeta));
        change.setAfter(mapper.valueToTree(afterMeta));
        change.setEffectiveAt(Instant.now());
        changes.save(change);
        audit.recordWithReason(auth.organizationId(), auth.userId(), "EMPLOYEE_STATUTORY_UPDATED", "Employee", id, reason, null);
        Map<String, Object> out = mapper.convertValue(updated, new com.fasterxml.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() { });
        out.put("panNumber", mask(updated.getPanNumber(), 4));
        out.put("uanNumber", mask(updated.getUanNumber(), 4));
        out.put("esicNumber", mask(updated.getEsicNumber(), 4));
        out.put("bankIfsc", maskIfsc(updated.getBankIfsc()));
        return out;
    }
}
