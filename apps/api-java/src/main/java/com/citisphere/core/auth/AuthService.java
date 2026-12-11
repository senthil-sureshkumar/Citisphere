package com.citisphere.core.auth;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.OrganizationStatus;
import com.citisphere.core.domain.OtpChallenge;
import com.citisphere.core.domain.OtpPurpose;
import com.citisphere.core.domain.RoleAssignment;
import com.citisphere.core.domain.Session;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.RoleAssignmentRepository;
import com.citisphere.core.repository.SessionRepository;
import com.citisphere.core.repository.UserRepository;
import com.citisphere.core.security.SessionProperties;
import com.citisphere.core.security.SessionTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Sign-in, second factor, sessions and sign-out. */
@Service
public class AuthService {

    private static final String LOGIN_FAILURE = "Invalid organization or credentials";
    private static final int MAX_FAILED_LOGINS = 5;
    private static final Duration LOCK_TIME = Duration.ofMinutes(15);

    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final RoleAssignmentRepository assignments;
    private final SessionRepository sessions;
    private final OtpService otp;
    private final AuditWriter audit;
    private final PasswordEncoder passwords;
    private final SessionProperties properties;

    // Verified against when no real hash exists, so unknown accounts cost the same Argon2 time as real ones.
    private final String dummyHash;

    public AuthService(OrganizationRepository organizations, UserRepository users, EmployeeRepository employees,
            RoleAssignmentRepository assignments, SessionRepository sessions, OtpService otp, AuditWriter audit,
            PasswordEncoder passwords, SessionProperties properties) {
        this.organizations = organizations;
        this.users = users;
        this.employees = employees;
        this.assignments = assignments;
        this.sessions = sessions;
        this.otp = otp;
        this.audit = audit;
        this.passwords = passwords;
        this.properties = properties;
        this.dummyHash = passwords.encode(SessionTokens.randomToken(16));
    }

    public record ClientInfo(String ipAddress, String userAgent) {
    }

    /** Returns either an MFA challenge or a finished sign-in, never both. */
    @Transactional(noRollbackFor = ApiException.class)
    public Object login(AuthRequests.Login request, ClientInfo client) {
        String slug = request.organizationSlug().trim().toLowerCase();
        Optional<Organization> found = organizations.findBySlug(slug);
        if (found.isEmpty() || found.get().getStatus() != OrganizationStatus.ACTIVE) {
            matches(null, request.password());
            throw ApiException.unauthorized(LOGIN_FAILURE);
        }
        Organization organization = found.get();
        User user = users.findByOrganizationIdAndEmail(organization.getId(), request.email().trim().toLowerCase())
                .orElse(null);
        Employee employee = user == null ? null : employees.findByUserId(user.getId()).orElse(null);

        // Always spend one Argon2 verification and answer with one message, so neither timing nor wording reveals
        // whether the account exists, is locked, is suspended or has no password.
        boolean passwordOk = matches(user == null ? null : user.getPasswordHash(), request.password());
        boolean locked = user != null && user.getLockedUntil() != null && user.getLockedUntil().isAfter(Instant.now());
        if (locked || user == null || user.getPasswordHash() == null || employee == null || !isWorking(employee)
                || user.getStatus() != UserStatus.ACTIVE || !passwordOk) {
            // Guesses made while locked neither extend the lock nor count towards the next one.
            if (user != null && !locked) {
                recordFailure(user);
            }
            throw ApiException.unauthorized(LOGIN_FAILURE);
        }
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        users.save(user);

        if (user.isMfaEnabled()) {
            OtpService.Issued issued = otp.issue(new OtpService.Recipient(organization.getId(), user.getId(),
                    user.getEmail(), employee.getFirstName(), organization.getName()),
                    OtpPurpose.LOGIN_VERIFICATION, false);
            return new AuthResults.MfaChallenge(true, issued.challengeToken(), issued.expiresAt(),
                    issued.resendAvailableAt());
        }
        AuthResults.SignedIn signedIn = startSession(user, organization, employee, client);
        audit.record(organization.getId(), user.getId(), "LOGIN", "Session", sessionIdOf(signedIn), null);
        return signedIn;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AuthResults.SignedIn verifyMfa(AuthRequests.VerifyCode request, ClientInfo client) {
        OtpChallenge challenge = otp.verify(request.challengeToken(), request.code(), OtpPurpose.LOGIN_VERIFICATION);
        User user = users.findById(challenge.getUserId()).orElseThrow(this::invalidCode);
        Organization organization = organizations.findById(challenge.getOrganizationId())
                .orElseThrow(this::invalidCode);
        Employee employee = employees.findByUserId(user.getId()).orElseThrow(this::invalidCode);
        if (user.getStatus() != UserStatus.ACTIVE || organization.getStatus() != OrganizationStatus.ACTIVE
                || !isWorking(employee)) {
            throw invalidCode();
        }
        otp.consume(challenge);
        AuthResults.SignedIn signedIn = startSession(user, organization, employee, client);
        audit.record(organization.getId(), user.getId(), "OTP_VERIFICATION_SUCCEEDED", "OtpChallenge",
                challenge.getId(), Map.of("purpose", "LOGIN_VERIFICATION"));
        audit.record(organization.getId(), user.getId(), "MFA_LOGIN_VERIFIED", "Session", sessionIdOf(signedIn),
                Map.of("purpose", "LOGIN_VERIFICATION"));
        return signedIn;
    }

    @Transactional
    public AuthResults.MfaChallenge resendLoginCode(AuthRequests.ResendCode request) {
        OtpChallenge challenge = otpChallengeFor(request.challengeToken());
        User user = users.findById(challenge.getUserId()).orElseThrow(this::invalidChallenge);
        Organization organization = organizations.findById(challenge.getOrganizationId())
                .orElseThrow(this::invalidChallenge);
        Employee employee = employees.findByUserId(user.getId()).orElse(null);
        if (!user.isMfaEnabled() || user.getStatus() != UserStatus.ACTIVE
                || organization.getStatus() != OrganizationStatus.ACTIVE || employee == null || !isWorking(employee)) {
            throw invalidChallenge();
        }
        OtpService.Issued issued = otp.issue(new OtpService.Recipient(organization.getId(), user.getId(),
                user.getEmail(), employee.getFirstName(), organization.getName()), OtpPurpose.LOGIN_VERIFICATION, true);
        return new AuthResults.MfaChallenge(true, issued.challengeToken(), issued.expiresAt(),
                issued.resendAvailableAt());
    }

    @Transactional(readOnly = true)
    public List<AuthResults.SessionView> sessions(String userId, String currentSessionId) {
        return sessions.findByUserIdAndExpiresAtAfterOrderByLastSeenAtDesc(userId, Instant.now()).stream()
                .map(s -> new AuthResults.SessionView(s.getId(), s.getCreatedAt(), s.getLastSeenAt(),
                        s.getExpiresAt(), s.getIpAddress(), s.getUserAgent(), s.getId().equals(currentSessionId)))
                .toList();
    }

    @Transactional
    public Map<String, Object> revokeSession(String userId, String sessionId) {
        if (sessions.deleteByIdAndUserId(sessionId, userId) == 0) {
            throw ApiException.badRequest("Session was not found");
        }
        return Map.of("revoked", true);
    }

    @Transactional
    public void logout(String sessionId) {
        sessions.deleteById(sessionId);
    }

    // ---------------------------------------------------------------- helpers

    private AuthResults.SignedIn startSession(User user, Organization organization, Employee employee,
            ClientInfo client) {
        String token = SessionTokens.randomToken(48);
        Session session = new Session();
        session.setOrganizationId(organization.getId());
        session.setUserId(user.getId());
        session.setTokenHash(SessionTokens.sha256Hex(token));
        session.setExpiresAt(Instant.now().plus(properties.ttl()));
        session.setIpAddress(truncate(client.ipAddress(), 100));
        session.setUserAgent(truncate(client.userAgent(), 500));
        sessions.save(session);
        user.setLastLoginAt(Instant.now());
        users.save(user);
        List<RoleAssignment> roles = assignments.findByUserId(user.getId());
        AuthResults.UserView view = new AuthResults.UserView(user.getId(), user.getOrganizationId(),
                organization.getSlug(), user.getEmail(), employee.getId(),
                employee.getFirstName() + " " + employee.getLastName(),
                roles.stream().map(r -> new AuthResults.RoleView(r.getRole().name(), r.getScope().name(),
                        r.getDepartmentId())).toList());
        return new AuthResults.SignedIn(token, session.getExpiresAt(), view, session.getId());
    }

    private void recordFailure(User user) {
        int failures = user.getFailedLoginAttempts() + 1;
        boolean lock = failures >= MAX_FAILED_LOGINS;
        user.setFailedLoginAttempts(lock ? 0 : failures);
        user.setLockedUntil(lock ? Instant.now().plus(LOCK_TIME) : null);
        users.save(user);
    }

    private boolean matches(String hash, String password) {
        try {
            if (hash != null) {
                return passwords.matches(password, hash);
            }
            passwords.matches(password, dummyHash);
        } catch (RuntimeException malformedHash) {
            // A malformed hash is treated as a mismatch.
        }
        return false;
    }

    private OtpChallenge otpChallengeFor(String challengeToken) {
        return otp.find(challengeToken, OtpPurpose.LOGIN_VERIFICATION).orElseThrow(this::invalidChallenge);
    }

    private static boolean isWorking(Employee employee) {
        return employee.getStatus() == EmployeeStatus.ACTIVE
                || employee.getStatus() == EmployeeStatus.LEAVE_OF_ABSENCE;
    }

    private static String truncate(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }

    private ApiException invalidCode() {
        return ApiException.unauthorized("Verification code is invalid or expired");
    }

    private ApiException invalidChallenge() {
        return ApiException.unauthorized("Verification challenge is invalid or expired");
    }

    private static String sessionIdOf(AuthResults.SignedIn signedIn) {
        return signedIn.sessionId();
    }
}
