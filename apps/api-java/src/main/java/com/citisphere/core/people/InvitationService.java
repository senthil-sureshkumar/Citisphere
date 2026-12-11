package com.citisphere.core.people;

import com.citisphere.core.access.Access;
import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Outbox;
import com.citisphere.core.common.Runtime;
import com.citisphere.core.domain.Department;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Invitation;
import com.citisphere.core.domain.InvitationStatus;
import com.citisphere.core.domain.LeaveBalance;
import com.citisphere.core.domain.RoleAssignment;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.domain.Team;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.repository.DepartmentRepository;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.InvitationRepository;
import com.citisphere.core.repository.LeaveBalanceRepository;
import com.citisphere.core.repository.LeavePolicyRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.RoleAssignmentRepository;
import com.citisphere.core.repository.TeamRepository;
import com.citisphere.core.repository.UserRepository;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.SessionTokens;
import com.citisphere.core.workforce.WorkforceFacts;
import com.citisphere.core.workforce.WorkforceFacts.State;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Invitations, account provisioning and user access for employees. */
@Service
public class InvitationService {

    private final Db db;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final DepartmentRepository departments;
    private final TeamRepository teams;
    private final OrganizationRepository organizations;
    private final LeavePolicyRepository leavePolicies;
    private final LeaveBalanceRepository leaveBalances;
    private final RoleAssignmentRepository roleAssignments;
    private final InvitationRepository invitations;
    private final WorkforceFacts facts;
    private final IndependentDecision independent;
    private final Outbox outbox;
    private final AuditWriter audit;

    public InvitationService(Db db, UserRepository users, EmployeeRepository employees, DepartmentRepository departments,
            TeamRepository teams, OrganizationRepository organizations, LeavePolicyRepository leavePolicies,
            LeaveBalanceRepository leaveBalances, RoleAssignmentRepository roleAssignments,
            InvitationRepository invitations, WorkforceFacts facts, IndependentDecision independent, Outbox outbox,
            AuditWriter audit) {
        this.db = db;
        this.users = users;
        this.employees = employees;
        this.departments = departments;
        this.teams = teams;
        this.organizations = organizations;
        this.leavePolicies = leavePolicies;
        this.leaveBalances = leaveBalances;
        this.roleAssignments = roleAssignments;
        this.invitations = invitations;
        this.facts = facts;
        this.independent = independent;
        this.outbox = outbox;
        this.audit = audit;
    }

    /** Everything create() needs, whether it came from People or from an invitation. */
    public record NewEmployee(String employeeNumber, String firstName, String lastName, String workEmail, String jobTitle,
            String departmentId, String teamId, String managerId, Instant joinedAt, RoleCode role, ScopeType scope) {
    }

    private static String activationUrl(String token) {
        return Runtime.webOrigin() + "/activate?token=" + token;
    }

    private static String developmentLink(String token) {
        return Runtime.isProductionLike() ? null : activationUrl(token);
    }

    private void validateAccess(RoleCode role, ScopeType scope, String departmentId) {
        if (role == RoleCode.EMPLOYEE && scope != ScopeType.SELF) throw ApiException.badRequest("Employee access must use self scope");
        if (role == RoleCode.HR && scope != ScopeType.ORGANIZATION) throw ApiException.badRequest("HR access must use organization scope");
        if (role == RoleCode.EXECUTIVE && scope != ScopeType.DEPARTMENT && scope != ScopeType.ORGANIZATION) {
            throw ApiException.badRequest("Executive access must use department or organization scope");
        }
        if (scope == ScopeType.DEPARTMENT && (departmentId == null || departmentId.isEmpty())) {
            throw ApiException.badRequest("Department scope requires a department");
        }
    }

    private void assertSeatAvailable(String organizationId) {
        var sub = db.one("""
                SELECT "employeeLimit" FROM "Subscription"
                WHERE "organizationId" = :org AND "status" IN ('TRIALING','ACTIVE')
                ORDER BY "createdAt" DESC LIMIT 1
                """, Db.params("org", organizationId));
        if (sub.isEmpty() || sub.get().get("employeeLimit") == null) return;
        long limit = ((Number) sub.get().get("employeeLimit")).longValue();
        long occupied = db.count("SELECT count(*) FROM \"Employee\" WHERE \"organizationId\" = :org AND \"status\" <> 'OFFBOARDED'",
                Db.params("org", organizationId));
        if (occupied >= limit) throw ApiException.conflict("The organization has reached its current employee plan limit");
    }

    /** Result of provisioning: ids plus the one-time token (never returned in production-like environments). */
    public record Provisioned(Employee employee, Invitation invitation, String token) {
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Provisioned provision(AuthContext auth, NewEmployee in) {
        Access.requireOrganizationHr(auth);
        String org = auth.organizationId();
        String email = in.workEmail().trim().toLowerCase();
        if (users.findByOrganizationIdAndEmail(org, email).isPresent()) {
            throw ApiException.conflict("A user with this work email already exists");
        }
        Department department = departments.findByIdAndOrganizationId(in.departmentId(), org)
                .orElseThrow(() -> ApiException.notFound("Department not found"));
        var organization = organizations.findById(org).orElse(null);
        Team team = null;
        if (in.teamId() != null && !in.teamId().isEmpty()) {
            team = teams.findByIdAndOrganizationId(in.teamId(), org).orElse(null);
            if (team == null || !team.getDepartmentId().equals(department.getId())) {
                throw ApiException.badRequest("Team must belong to the selected department");
            }
        }
        if (in.managerId() != null && !in.managerId().isEmpty()
                && employees.findByIdAndOrganizationId(in.managerId(), org).isEmpty()) {
            throw ApiException.notFound("Manager not found");
        }
        String token = SessionTokens.randomToken(32);
        String tokenHash = SessionTokens.sha256Hex(token);
        Instant joinedAt = in.joinedAt() == null ? Instant.now() : in.joinedAt();

        assertSeatAvailable(org);
        User user = new User();
        user.setOrganizationId(org);
        user.setEmail(email);
        user.setStatus(UserStatus.INVITED);
        user = users.saveAndFlush(user);

        if (employeeNumberTaken(org, in.employeeNumber().trim())) {
            throw ApiException.conflict("That work email or employee number already exists in this organization");
        }
        Employee employee = new Employee();
        employee.setOrganizationId(org);
        employee.setUserId(user.getId());
        employee.setEmployeeNumber(in.employeeNumber().trim());
        employee.setFirstName(in.firstName().trim());
        employee.setLastName(in.lastName().trim());
        employee.setWorkEmail(email);
        employee.setJobTitle(in.jobTitle().trim());
        employee.setDepartmentId(department.getId());
        employee.setTeamId(team == null ? null : team.getId());
        employee.setManagerId(in.managerId() == null || in.managerId().isEmpty() ? null : in.managerId());
        employee.setStatus(EmployeeStatus.PREBOARDING);
        employee.setJoinedAt(joinedAt);
        employee = employees.saveAndFlush(employee);

        for (var policy : leavePolicies.findByOrganizationIdAndActiveTrue(org)) {
            LeaveBalance balance = new LeaveBalance();
            balance.setOrganizationId(org);
            balance.setEmployeeId(employee.getId());
            balance.setPolicyId(policy.getId());
            balance.setYear(joinedAt.atZone(ZoneOffset.UTC).getYear());
            balance.setEntitled(policy.getAnnualDays());
            leaveBalances.save(balance);
        }
        facts.record(State.of(employee, department.getName(), team == null ? null : team.getName()), null,
                WorkforceHistoryEventType.EMPLOYMENT_START, joinedAt, "EMPLOYEE_CREATE",
                "employee:" + employee.getId() + ":start", auth.userId());

        RoleAssignment base = new RoleAssignment();
        base.setOrganizationId(org);
        base.setUserId(user.getId());
        base.setRole(RoleCode.EMPLOYEE);
        base.setScope(ScopeType.SELF);
        roleAssignments.save(base);
        if (in.role() != RoleCode.EMPLOYEE) {
            RoleAssignment extra = new RoleAssignment();
            extra.setOrganizationId(org);
            extra.setUserId(user.getId());
            extra.setRole(in.role());
            extra.setScope(in.scope());
            extra.setDepartmentId(in.scope() == ScopeType.DEPARTMENT ? department.getId() : null);
            roleAssignments.save(extra);
        }
        Invitation invitation = new Invitation();
        invitation.setOrganizationId(org);
        invitation.setEmail(email);
        invitation.setTokenHash(tokenHash);
        invitation.setRole(in.role());
        invitation.setScope(in.scope());
        invitation.setExpiresAt(Instant.now().plus(72, ChronoUnit.HOURS));
        invitation = invitations.saveAndFlush(invitation);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("firstName", in.firstName().trim());
        payload.put("organizationName", organization == null ? auth.organizationSlug() : organization.getName());
        payload.put("organizationSlug", auth.organizationSlug());
        payload.put("invitationId", invitation.getId());
        payload.put("activationUrl", activationUrl(token));
        payload.put("expiresInHours", 72);
        outbox.enqueue(org, email, "EMPLOYEE_ACTIVATION", "Activate your CitiSphere account", payload);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("email", email);
        meta.put("role", in.role());
        audit.record(org, auth.userId(), "EMPLOYEE_INVITED", "Employee", employee.getId(), meta);
        return new Provisioned(employee, invitation, token);
    }

    private boolean employeeNumberTaken(String org, String number) {
        return db.count("SELECT count(*) FROM \"Employee\" WHERE \"organizationId\" = :org AND \"employeeNumber\" = :n",
                Db.params("org", org, "n", number)) > 0;
    }

    /** POST /people: always provisions Employee access with self scope. */
    public Map<String, Object> createPerson(AuthContext auth, Body in) {
        Access.requireOrganizationHr(auth);
        RoleCode role = in.has("role") ? in.enumVal("role", RoleCode.class, true) : RoleCode.EMPLOYEE;
        ScopeType scope = in.has("scope") ? in.enumVal("scope", ScopeType.class, true) : ScopeType.SELF;
        if (role != RoleCode.EMPLOYEE || scope != ScopeType.SELF) {
            throw ApiException.badRequest("People creation always provisions Employee access with self scope");
        }
        NewEmployee input = new NewEmployee(in.req("employeeNumber", 200), in.req("firstName", 200), in.req("lastName", 200),
                requiredEmail(in, "workEmail"), in.req("jobTitle", 200), in.req("departmentId", 200), in.str("teamId"),
                in.str("managerId"), in.date("joinedAt", false), role, scope);
        validateAccess(role, scope, input.departmentId());
        Provisioned p = provision(auth, input);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("employee", p.employee());
        out.put("invitation", p.invitation());
        if (!Runtime.isProductionLike()) {
            out.put("activationToken", p.token());
            out.put("activationUrl", activationUrl(p.token()));
        }
        out.put("delivery", Runtime.isProductionLike() ? "QUEUED" : "DEVELOPMENT_TOKEN_RETURNED");
        return out;
    }

    private static String requiredEmail(Body in, String key) {
        String v = in.email(key, true);
        return v;
    }

    public Map<String, Object> createInvitation(AuthContext auth, Body in) {
        RoleCode role = in.has("roleCode") ? in.enumVal("roleCode", RoleCode.class, true) : RoleCode.EMPLOYEE;
        ScopeType scope = in.has("scopeType") ? in.enumVal("scopeType", ScopeType.class, true) : ScopeType.SELF;
        NewEmployee input = new NewEmployee(in.req("employeeNumber", 40), in.req("firstName", 80), in.req("lastName", 80),
                requiredEmail(in, "email"), in.req("jobTitle", 120), in.req("departmentId", 200), in.str("teamId"),
                in.str("managerId"), in.date("joinedAt", false), role, scope);
        return invite(auth, input);
    }

    private Map<String, Object> invite(AuthContext auth, NewEmployee input) {
        validateAccess(input.role(), input.scope(), input.departmentId());
        Provisioned p = provision(auth, input);
        return invitationView(auth, p.invitation().getId(), developmentLink(p.token()));
    }

    @Transactional
    public List<Map<String, Object>> listInvitations(AuthContext auth) {
        Access.requireOrganizationHr(auth);
        db.update("UPDATE \"Invitation\" SET \"status\" = 'EXPIRED' WHERE \"organizationId\" = :org AND \"status\" = 'PENDING' AND \"expiresAt\" <= now()",
                Db.params("org", auth.organizationId()));
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : db.rows("SELECT \"id\" FROM \"Invitation\" WHERE \"organizationId\" = :org ORDER BY \"createdAt\" DESC LIMIT 200",
                Db.params("org", auth.organizationId()))) {
            out.add(invitationView(auth, (String) row.get("id"), null));
        }
        return out;
    }

    @Transactional
    public Map<String, Object> resendInvitation(AuthContext auth, String id) {
        Access.requireOrganizationHr(auth);
        Invitation invitation = invitations.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Invitation not found"));
        if (invitation.getStatus() == InvitationStatus.ACCEPTED) {
            throw ApiException.badRequest("Activated accounts cannot be invited again");
        }
        long recent = db.count("""
                SELECT count(*) FROM "EmailOutbox" WHERE "organizationId" = :org AND "recipient" = :r
                AND "template" = 'EMPLOYEE_ACTIVATION' AND "createdAt" >= now() - interval '60 seconds'
                """, Db.params("org", auth.organizationId(), "r", invitation.getEmail()));
        if (recent > 0) throw ApiException.badRequest("Wait one minute before resending this invitation");
        User user = users.findByOrganizationIdAndEmail(auth.organizationId(), invitation.getEmail()).orElse(null);
        Employee employee = user == null ? null : employees.findByUserId(user.getId()).orElse(null);
        if (employee == null) throw ApiException.notFound("Invited employee account is unavailable");
        var organization = organizations.findById(auth.organizationId()).orElse(null);
        String token = SessionTokens.randomToken(32);
        String previousStatus = invitation.getStatus().name();
        invitation.setTokenHash(SessionTokens.sha256Hex(token));
        invitation.setStatus(InvitationStatus.PENDING);
        invitation.setExpiresAt(Instant.now().plus(72, ChronoUnit.HOURS));
        invitation.setAcceptedAt(null);
        invitations.saveAndFlush(invitation);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("firstName", employee.getFirstName());
        payload.put("organizationName", organization == null ? auth.organizationSlug() : organization.getName());
        payload.put("organizationSlug", auth.organizationSlug());
        payload.put("invitationId", id);
        payload.put("activationUrl", activationUrl(token));
        payload.put("expiresInHours", 72);
        outbox.enqueue(auth.organizationId(), invitation.getEmail(), "EMPLOYEE_ACTIVATION", "Your new CitiSphere activation link", payload);
        audit.record(auth.organizationId(), auth.userId(),
                "REVOKED".equals(previousStatus) ? "INVITATION_REISSUED" : "INVITATION_RESENT", "Invitation", id,
                Map.of("email", invitation.getEmail()));
        return invitationView(auth, id, developmentLink(token));
    }

    @Transactional
    public Map<String, Object> revokeInvitation(AuthContext auth, String id) {
        Access.requireOrganizationHr(auth);
        Invitation invitation = invitations.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Invitation not found"));
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw ApiException.badRequest("Only pending invitations can be revoked");
        }
        invitation.setStatus(InvitationStatus.REVOKED);
        invitations.save(invitation);
        audit.record(auth.organizationId(), auth.userId(), "INVITATION_REVOKED", "Invitation", id, Map.of("email", invitation.getEmail()));
        return Map.of("revoked", true);
    }

    public List<Map<String, Object>> listUserAccess(AuthContext auth) {
        Access.requireOrganizationHr(auth);
        var p = Db.params("org", auth.organizationId());
        List<Map<String, Object>> assignmentRows = db.rows("""
                SELECT a."userId", a."role", a."scope", a."departmentId", d."name" AS "dName"
                FROM "RoleAssignment" a LEFT JOIN "Department" d ON d."id" = a."departmentId"
                WHERE a."organizationId" = :org ORDER BY a."createdAt" ASC
                """, p);
        Map<String, List<Map<String, Object>>> byUser = new HashMap<>();
        for (Map<String, Object> a : assignmentRows) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("role", a.get("role"));
            entry.put("scope", a.get("scope"));
            entry.put("departmentId", a.get("departmentId"));
            entry.put("department", a.get("departmentId") == null ? null : Map.of("id", a.get("departmentId"), "name", a.get("dName")));
            byUser.computeIfAbsent((String) a.get("userId"), k -> new ArrayList<>()).add(entry);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : db.rows("""
                SELECT u."id", u."email", u."status", e."id" AS "eId", e."employeeNumber", e."firstName", e."lastName",
                       e."jobTitle", e."departmentId", d."name" AS "dName"
                FROM "User" u JOIN "Employee" e ON e."userId" = u."id"
                LEFT JOIN "Department" d ON d."id" = e."departmentId"
                WHERE u."organizationId" = :org ORDER BY u."email" ASC
                """, p)) {
            Map<String, Object> employee = new LinkedHashMap<>();
            employee.put("id", r.get("eId"));
            employee.put("employeeNumber", r.get("employeeNumber"));
            employee.put("firstName", r.get("firstName"));
            employee.put("lastName", r.get("lastName"));
            employee.put("jobTitle", r.get("jobTitle"));
            employee.put("departmentId", r.get("departmentId"));
            employee.put("department", r.get("departmentId") == null ? null : Map.of("id", r.get("departmentId"), "name", r.get("dName")));
            Map<String, Object> user = new LinkedHashMap<>();
            user.put("id", r.get("id"));
            user.put("email", r.get("email"));
            user.put("status", r.get("status"));
            user.put("employee", employee);
            user.put("assignments", byUser.getOrDefault((String) r.get("id"), List.of()));
            out.add(user);
        }
        return out;
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public Map<String, Object> updateUserAccess(AuthContext auth, String userId, Body in) {
        Access.requireOrganizationHr(auth);
        RoleCode role = in.enumVal("roleCode", RoleCode.class, true);
        ScopeType scope = in.enumVal("scopeType", ScopeType.class, true);
        String departmentId = in.str("departmentId");
        validateAccess(role, scope, departmentId == null ? "" : departmentId);
        User target = users.findById(userId).filter(u -> u.getOrganizationId().equals(auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Employee account not found"));
        if (employees.findByUserId(userId).isEmpty()) throw ApiException.notFound("Employee account not found");
        Department department = null;
        if (scope == ScopeType.DEPARTMENT) {
            department = departments.findByIdAndOrganizationId(departmentId, auth.organizationId()).orElse(null);
            if (department == null) throw ApiException.badRequest("Department scope must use a department in this organization");
        }
        var before = roleAssignments.findByUserId(userId);
        boolean removesHr = before.stream().anyMatch(a -> a.getRole() == RoleCode.HR && a.getScope() == ScopeType.ORGANIZATION)
                && !(role == RoleCode.HR && scope == ScopeType.ORGANIZATION);
        if (removesHr) independent.assertHrContinuity(auth.organizationId(), userId);
        db.update("DELETE FROM \"RoleAssignment\" WHERE \"organizationId\" = :org AND \"userId\" = :u",
                Db.params("org", auth.organizationId(), "u", userId));
        RoleAssignment base = new RoleAssignment();
        base.setOrganizationId(auth.organizationId());
        base.setUserId(userId);
        base.setRole(RoleCode.EMPLOYEE);
        base.setScope(ScopeType.SELF);
        roleAssignments.save(base);
        if (role != RoleCode.EMPLOYEE) {
            RoleAssignment extra = new RoleAssignment();
            extra.setOrganizationId(auth.organizationId());
            extra.setUserId(userId);
            extra.setRole(role);
            extra.setScope(scope);
            extra.setDepartmentId(scope == ScopeType.DEPARTMENT ? department.getId() : null);
            roleAssignments.save(extra);
        }
        db.update("UPDATE \"Invitation\" SET \"role\" = CAST(:r AS \"RoleCode\"), \"scope\" = CAST(:s AS \"ScopeType\") WHERE \"organizationId\" = :org AND \"email\" = :e AND \"status\" = 'PENDING'",
                Db.params("r", role.name(), "s", scope.name(), "org", auth.organizationId(), "e", target.getEmail()));
        db.update("DELETE FROM \"Session\" WHERE \"organizationId\" = :org AND \"userId\" = :u",
                Db.params("org", auth.organizationId(), "u", userId));
        List<Map<String, Object>> beforeMeta = new ArrayList<>();
        for (var a : before) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("role", a.getRole());
            m.put("scope", a.getScope());
            m.put("departmentId", a.getDepartmentId());
            beforeMeta.add(m);
        }
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("role", role);
        after.put("scope", scope);
        after.put("departmentId", scope == ScopeType.DEPARTMENT ? department.getId() : null);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("before", beforeMeta);
        meta.put("after", after);
        audit.record(auth.organizationId(), auth.userId(), "USER_ACCESS_UPDATED", "User", userId, meta);
        return Map.of("updated", true, "sessionsRevoked", true);
    }

    /* ---------------- CSV import ---------------- */

    private static List<String> csvLine(String line) {
        List<String> values = new ArrayList<>();
        StringBuilder value = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"' && quoted && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                value.append('"');
                i++;
            } else if (c == '"') {
                quoted = !quoted;
            } else if (c == ',' && !quoted) {
                values.add(value.toString());
                value.setLength(0);
            } else {
                value.append(c);
            }
        }
        values.add(value.toString());
        return values;
    }

    public Map<String, Object> previewInvitations(AuthContext auth, String csv) {
        Access.requireOrganizationHr(auth);
        List<String> lines = new ArrayList<>();
        for (String l : csv.trim().split("\\r?\\n")) if (!l.isEmpty()) lines.add(l);
        if (lines.size() < 2) throw ApiException.badRequest("CSV must include a header and at least one employee row");
        if (lines.size() > 201) throw ApiException.badRequest("Import up to 200 employees at a time");
        List<String> headers = csvLine(lines.get(0)).stream().map(String::trim).toList();
        List<String> required = List.of("email", "firstName", "lastName", "employeeNumber", "jobTitle", "departmentCode");
        for (String field : required) {
            if (!headers.contains(field)) throw ApiException.badRequest("CSV headers must include: " + String.join(", ", required));
        }
        var p = Db.params("org", auth.organizationId());
        Map<String, Map<String, Object>> departmentMap = new HashMap<>();
        for (var d : db.rows("SELECT \"id\", \"code\", \"name\" FROM \"Department\" WHERE \"organizationId\" = :org", p)) {
            departmentMap.put(((String) d.get("code")).toLowerCase(), d);
        }
        Map<String, Map<String, Object>> teamMap = new HashMap<>();
        for (var t : db.rows("SELECT \"id\", \"code\", \"name\", \"departmentId\" FROM \"Team\" WHERE \"organizationId\" = :org", p)) {
            teamMap.put(((String) t.get("code")).toLowerCase(), t);
        }
        Set<String> existingEmails = new HashSet<>();
        for (var u : db.rows("SELECT \"email\" FROM \"User\" WHERE \"organizationId\" = :org", p)) {
            existingEmails.add(((String) u.get("email")).toLowerCase());
        }
        Map<String, Map<String, Object>> managerMap = new HashMap<>();
        Set<String> existingNumbers = new HashSet<>();
        for (var e : db.rows("SELECT \"id\", \"employeeNumber\", \"workEmail\" FROM \"Employee\" WHERE \"organizationId\" = :org", p)) {
            managerMap.put(((String) e.get("workEmail")).toLowerCase(), e);
            existingNumbers.add(((String) e.get("employeeNumber")).toLowerCase());
        }
        Set<String> seenEmails = new HashSet<>();
        Set<String> seenNumbers = new HashSet<>();
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int index = 1; index < lines.size(); index++) {
            List<String> values = csvLine(lines.get(index));
            Map<String, String> raw = new HashMap<>();
            for (int c = 0; c < headers.size(); c++) raw.put(headers.get(c), c < values.size() ? values.get(c).trim() : "");
            String email = raw.getOrDefault("email", "").toLowerCase();
            String employeeNumber = raw.getOrDefault("employeeNumber", "");
            String departmentCode = raw.getOrDefault("departmentCode", "").toUpperCase();
            String roleCode = (raw.getOrDefault("roleCode", "").isEmpty() ? "EMPLOYEE" : raw.get("roleCode")).toUpperCase();
            String scopeType = (raw.getOrDefault("scopeType", "").isEmpty() ? "SELF" : raw.get("scopeType")).toUpperCase();
            var department = departmentMap.get(departmentCode.toLowerCase());
            String teamCode = raw.getOrDefault("teamCode", "").toUpperCase();
            var team = teamCode.isEmpty() ? null : teamMap.get(teamCode.toLowerCase());
            String managerEmail = raw.getOrDefault("managerEmail", "").toLowerCase();
            var manager = managerEmail.isEmpty() ? null : managerMap.get(managerEmail);
            String joinedAt = raw.getOrDefault("joiningDate", "");
            Set<String> errors = new LinkedHashSet<>();
            List<String> warnings = new ArrayList<>();
            for (String field : required) if (raw.getOrDefault(field, "").isEmpty()) errors.add(field + " is required");
            if (!email.isEmpty() && !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) errors.add("email is invalid");
            if (!roleCode.equals("EMPLOYEE") || !scopeType.equals("SELF")) {
                errors.add("Bulk import provisions EMPLOYEE with SELF scope; assign elevated access in Company Access");
            }
            if (department == null) errors.add("departmentCode " + (departmentCode.isEmpty() ? "(empty)" : departmentCode) + " was not found");
            if (!teamCode.isEmpty() && team == null) errors.add("teamCode " + teamCode + " was not found");
            if (team != null && department != null && !team.get("departmentId").equals(department.get("id"))) {
                errors.add("teamCode " + teamCode + " does not belong to departmentCode " + departmentCode);
            }
            if (!managerEmail.isEmpty() && manager == null) errors.add("managerEmail " + managerEmail + " was not found in this company");
            if (!joinedAt.isEmpty()) {
                try {
                    Body.Dates.parse(joinedAt, "joiningDate");
                } catch (ApiException ex) {
                    errors.add("joiningDate is invalid");
                }
            } else {
                warnings.add("joiningDate omitted; the import date will be used");
            }
            if (existingEmails.contains(email)) errors.add("email already exists in this company");
            if (existingNumbers.contains(employeeNumber.toLowerCase())) errors.add("employeeNumber already exists in this company");
            if (seenEmails.contains(email)) errors.add("email is duplicated in this file");
            if (seenNumbers.contains(employeeNumber.toLowerCase())) errors.add("employeeNumber is duplicated in this file");
            if (!email.isEmpty()) seenEmails.add(email);
            if (!employeeNumber.isEmpty()) seenNumbers.add(employeeNumber.toLowerCase());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("row", index + 1);
            row.put("email", email);
            row.put("firstName", raw.getOrDefault("firstName", ""));
            row.put("lastName", raw.getOrDefault("lastName", ""));
            row.put("employeeNumber", employeeNumber);
            row.put("jobTitle", raw.getOrDefault("jobTitle", ""));
            row.put("roleCode", roleCode);
            row.put("scopeType", scopeType);
            row.put("departmentCode", departmentCode);
            row.put("departmentId", department == null ? "" : department.get("id"));
            row.put("departmentName", department == null ? "" : department.get("name"));
            row.put("teamCode", teamCode);
            row.put("teamId", team == null ? "" : team.get("id"));
            row.put("teamName", team == null ? "" : team.get("name"));
            row.put("managerEmail", managerEmail);
            row.put("managerId", manager == null ? "" : manager.get("id"));
            row.put("joinedAt", joinedAt);
            row.put("warnings", warnings);
            row.put("errors", new ArrayList<>(errors));
            rows.add(row);
        }
        long valid = rows.stream().filter(r -> ((List<?>) r.get("errors")).isEmpty()).count();
        long withWarnings = rows.stream().filter(r -> !((List<?>) r.get("warnings")).isEmpty()).count();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", rows.size());
        out.put("valid", valid);
        out.put("invalid", rows.size() - valid);
        out.put("warnings", withWarnings);
        out.put("rows", rows);
        return out;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> importInvitations(AuthContext auth, String csv) {
        Map<String, Object> preview = previewInvitations(auth, csv);
        List<Map<String, Object>> rows = (List<Map<String, Object>>) preview.get("rows");
        List<Map<String, Object>> errors = new ArrayList<>();
        int invited = 0;
        for (Map<String, Object> r : rows) {
            List<String> rowErrors = (List<String>) r.get("errors");
            if (!rowErrors.isEmpty()) {
                errors.add(Map.of("row", r.get("row"), "message", String.join("; ", rowErrors)));
            }
        }
        for (Map<String, Object> r : rows) {
            if (!((List<?>) r.get("errors")).isEmpty()) continue;
            try {
                String joined = (String) r.get("joinedAt");
                invite(auth, new NewEmployee((String) r.get("employeeNumber"), (String) r.get("firstName"),
                        (String) r.get("lastName"), (String) r.get("email"), (String) r.get("jobTitle"),
                        (String) r.get("departmentId"), emptyToNull((String) r.get("teamId")),
                        emptyToNull((String) r.get("managerId")),
                        joined.isEmpty() ? null : Body.Dates.parse(joined, "joiningDate"), RoleCode.EMPLOYEE, ScopeType.SELF));
                invited++;
            } catch (RuntimeException ex) {
                errors.add(Map.of("row", r.get("row"), "message", ex.getMessage() == null ? "Unable to invite employee" : ex.getMessage()));
            }
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("total", preview.get("total"));
        meta.put("invited", invited);
        meta.put("failed", errors.size());
        audit.record(auth.organizationId(), auth.userId(), "EMPLOYEE_IMPORT_COMPLETED", "Organization", auth.organizationId(), meta);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("invited", invited);
        out.put("failed", errors.size());
        out.put("errors", errors);
        return out;
    }

    private static String emptyToNull(String v) {
        return v == null || v.isEmpty() ? null : v;
    }

    private Map<String, Object> invitationView(AuthContext auth, String id, String activationUrl) {
        Invitation invitation = invitations.findByIdAndOrganizationId(id, auth.organizationId())
                .orElseThrow(() -> ApiException.notFound("Invitation not found"));
        var employee = db.one("""
                SELECT e."firstName", e."lastName", e."employeeNumber", e."jobTitle", d."id" AS "dId", d."name" AS "dName"
                FROM "User" u JOIN "Employee" e ON e."userId" = u."id" LEFT JOIN "Department" d ON d."id" = e."departmentId"
                WHERE u."organizationId" = :org AND u."email" = :email
                """, Db.params("org", auth.organizationId(), "email", invitation.getEmail()));
        var delivery = db.one("""
                SELECT "status", "attempts", "lastError", "sentAt" FROM "EmailOutbox"
                WHERE "organizationId" = :org AND "recipient" = :r AND "template" = 'EMPLOYEE_ACTIVATION'
                ORDER BY "createdAt" DESC LIMIT 1
                """, Db.params("org", auth.organizationId(), "r", invitation.getEmail()));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", invitation.getId());
        out.put("email", invitation.getEmail());
        out.put("firstName", employee.map(e -> e.get("firstName")).orElse(""));
        out.put("lastName", employee.map(e -> e.get("lastName")).orElse(""));
        out.put("employeeNumber", employee.map(e -> e.get("employeeNumber")).orElse(""));
        out.put("jobTitle", employee.map(e -> e.get("jobTitle")).orElse(""));
        out.put("roleCode", invitation.getRole());
        out.put("scopeType", invitation.getScope());
        out.put("status", invitation.getStatus());
        out.put("expiresAt", invitation.getExpiresAt());
        Object dept = employee.filter(e -> e.get("dId") != null).<Object>map(e -> Map.of("name", e.get("dName"))).orElse(null);
        out.put("department", dept);
        Map<String, Object> fallback = new LinkedHashMap<>();
        fallback.put("status", "PENDING");
        fallback.put("attempts", 0);
        fallback.put("lastError", null);
        fallback.put("sentAt", null);
        out.put("delivery", delivery.<Object>map(d -> d).orElse(fallback));
        if (activationUrl != null) out.put("activationUrl", activationUrl);
        return out;
    }
}
