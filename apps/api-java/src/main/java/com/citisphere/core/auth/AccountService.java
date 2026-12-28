package com.citisphere.core.auth;

import com.citisphere.core.common.Runtime;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.domain.Department;
import com.citisphere.core.domain.EmailOutbox;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeChange;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.EmployeeWorkforceFact;
import com.citisphere.core.domain.Invitation;
import com.citisphere.core.domain.InvitationStatus;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.OrganizationStatus;
import com.citisphere.core.domain.OtpChallenge;
import com.citisphere.core.domain.OtpPurpose;
import com.citisphere.core.domain.PasswordResetToken;
import com.citisphere.core.domain.Team;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.repository.DepartmentRepository;
import com.citisphere.core.repository.EmailOutboxRepository;
import com.citisphere.core.repository.EmployeeChangeRepository;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.EmployeeWorkforceFactRepository;
import com.citisphere.core.repository.InvitationRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.OtpChallengeRepository;
import com.citisphere.core.repository.PasswordResetTokenRepository;
import com.citisphere.core.repository.SessionRepository;
import com.citisphere.core.repository.TeamRepository;
import com.citisphere.core.repository.UserRepository;
import com.citisphere.core.security.SessionProperties;
import com.citisphere.core.security.SessionTokens;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Everything around a password or an email address: reset (link and code flows), change, two-step setting,
 * email verification, invitations and activation. Sign-in itself lives in {@link AuthService}.
 */
@Service
public class AccountService {

    private static final Duration RESET_LINK_TTL = Duration.ofMinutes(30);
    private static final Duration RESET_AUTHORIZATION_TTL = Duration.ofMinutes(15);
    private static final String RESET_INVALID = "Password reset challenge is invalid or expired";
    private static final String CODE_INVALID = "Verification code is invalid or expired";

    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final SessionRepository sessions;
    private final PasswordResetTokenRepository resetTokens;
    private final InvitationRepository invitations;
    private final OtpChallengeRepository otpChallenges;
    private final EmailOutboxRepository outbox;
    private final DepartmentRepository departments;
    private final TeamRepository teams;
    private final EmployeeChangeRepository changes;
    private final EmployeeWorkforceFactRepository facts;
    private final OtpService otp;
    private final DecoyChallenges decoys;
    private final AuditWriter audit;
    private final PasswordEncoder passwords;
    private final ObjectMapper mapper;
    private final SessionProperties properties;

    public AccountService(OrganizationRepository organizations, UserRepository users, EmployeeRepository employees,
            SessionRepository sessions, PasswordResetTokenRepository resetTokens, InvitationRepository invitations,
            OtpChallengeRepository otpChallenges, EmailOutboxRepository outbox, DepartmentRepository departments,
            TeamRepository teams, EmployeeChangeRepository changes, EmployeeWorkforceFactRepository facts,
            OtpService otp, DecoyChallenges decoys, AuditWriter audit, PasswordEncoder passwords,
            ObjectMapper mapper, SessionProperties properties) {
        this.organizations = organizations;
        this.users = users;
        this.employees = employees;
        this.sessions = sessions;
        this.resetTokens = resetTokens;
        this.invitations = invitations;
        this.otpChallenges = otpChallenges;
        this.outbox = outbox;
        this.departments = departments;
        this.teams = teams;
        this.changes = changes;
        this.facts = facts;
        this.otp = otp;
        this.decoys = decoys;
        this.audit = audit;
        this.passwords = passwords;
        this.mapper = mapper;
        this.properties = properties;
    }

    // ------------------------------------------------------------ password reset by code

    /** Always answers the same way, whether or not the account exists. Deliberately not transactional. */
    public Map<String, Object> requestPasswordResetCode(AuthRequests.ForgotPassword request) {
        Instant now = Instant.now();
        Map<String, Object> generic = resetCodeBody("If that account exists, a password reset code has been queued.",
                decoys.create(), now.plus(OtpService.TTL), now.plus(OtpService.RESEND_COOLDOWN));
        Optional<Eligible> account = findEligible(request.organizationSlug(), request.email());
        if (account.isEmpty()) {
            return generic;
        }
        Eligible e = account.get();
        try {
            OtpService.Issued issued = otp.issue(new OtpService.Recipient(e.organization().getId(),
                    e.user().getId(), e.user().getEmail(), e.employee().getFirstName(), e.organization().getName()),
                    OtpPurpose.PASSWORD_RESET, false);
            return resetCodeBody(String.valueOf(generic.get("message")), issued.challengeToken(), issued.expiresAt(),
                    issued.resendAvailableAt());
        } catch (ApiException tooMany) {
            if (tooMany.getRetryAfterSeconds() != null) {
                return generic;
            }
            throw tooMany;
        }
    }

    public Map<String, Object> resendPasswordResetCode(AuthRequests.ResendCode request) {
        OptionalLong decoyIssuedAt = decoys.issuedAt(request.challengeToken());
        if (decoyIssuedAt.isPresent()) {
            return resendDecoy(request.challengeToken(), decoyIssuedAt.getAsLong());
        }
        OtpChallenge challenge = otp.find(request.challengeToken(), OtpPurpose.PASSWORD_RESET)
                .orElseThrow(() -> ApiException.unauthorized(RESET_INVALID));
        Eligible account = eligibleByUserId(challenge.getUserId())
                .orElseThrow(() -> ApiException.unauthorized(RESET_INVALID));
        OtpService.Issued issued = otp.issue(recipient(account), OtpPurpose.PASSWORD_RESET, true);
        return resetCodeBody("A new password reset code has been queued.", issued.challengeToken(),
                issued.expiresAt(), issued.resendAvailableAt());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Map<String, Object> verifyPasswordResetCode(AuthRequests.VerifyCode request) {
        OtpChallenge challenge = otp.verify(request.challengeToken(), request.code(), OtpPurpose.PASSWORD_RESET);
        eligibleByUserId(challenge.getUserId()).orElseThrow(() -> ApiException.unauthorized(CODE_INVALID));
        otp.consume(challenge);
        resetTokens.retireOpen(challenge.getUserId(), Instant.now());
        String resetToken = SessionTokens.randomToken(32);
        Instant expiresAt = Instant.now().plus(RESET_AUTHORIZATION_TTL);
        PasswordResetToken authorization = saveResetToken(challenge.getOrganizationId(), challenge.getUserId(),
                resetToken, expiresAt);
        audit.record(challenge.getOrganizationId(), challenge.getUserId(), "OTP_VERIFICATION_SUCCEEDED",
                "OtpChallenge", challenge.getId(), Map.of("purpose", "PASSWORD_RESET"));
        audit.record(challenge.getOrganizationId(), challenge.getUserId(), "PASSWORD_RESET_OTP_VERIFIED",
                "PasswordResetToken", authorization.getId(), null);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("resetToken", resetToken);
        body.put("expiresAt", expiresAt);
        return body;
    }

    // ------------------------------------------------------------ password reset by link

    @Transactional
    public Map<String, Object> forgotPassword(AuthRequests.ForgotPassword request) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", "If that account exists, a secure password reset link has been queued.");
        Optional<Eligible> account = findEligible(request.organizationSlug(), request.email());
        if (account.isEmpty()) {
            return body;
        }
        Eligible e = account.get();
        String token = SessionTokens.randomToken(32);
        String origin = firstOrigin();
        String resetUrl = origin + "/#reset-password/" + token;
        resetTokens.retireOpen(e.user().getId(), Instant.now());
        saveResetToken(e.organization().getId(), e.user().getId(), token, Instant.now().plus(RESET_LINK_TTL));
        queueMail(e.organization().getId(), e.user().getEmail(), "PASSWORD_RESET", "Reset your CitiSphere password",
                Map.of("firstName", orThere(e.employee().getFirstName()), "organizationName",
                        e.organization().getName(), "resetUrl", resetUrl, "expiresInMinutes",
                        RESET_LINK_TTL.toMinutes()));
        audit.record(e.organization().getId(), e.user().getId(), "PASSWORD_RESET_REQUESTED", "User",
                e.user().getId(), null);
        if (!Runtime.isProductionLike() && !properties.secureCookie()) {
            body.put("resetUrl", resetUrl);
        }
        return body;
    }

    @Transactional
    public Map<String, Object> resetPassword(AuthRequests.ResetPassword request) {
        String invalid = "Password reset link is invalid or expired";
        PasswordResetToken record = resetTokens.findByTokenHash(SessionTokens.sha256Hex(request.token()))
                .orElseThrow(() -> ApiException.badRequest(invalid));
        if (record.getUsedAt() != null || !record.getExpiresAt().isAfter(Instant.now())
                || eligibleByUserId(record.getUserId()).isEmpty()) {
            throw ApiException.badRequest(invalid);
        }
        String hash = passwords.encode(request.password());
        Instant now = Instant.now();
        if (resetTokens.claim(record.getId(), now) != 1) {
            throw ApiException.badRequest(invalid);
        }
        User user = users.findById(record.getUserId()).orElseThrow(() -> ApiException.badRequest(invalid));
        user.setPasswordHash(hash);
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        users.save(user);
        resetTokens.retireOpen(user.getId(), now);
        otpChallenges.retireAllOpenForUser(user.getId(), now);
        sessions.deleteAllForUser(user.getId());
        audit.record(record.getOrganizationId(), user.getId(), "PASSWORD_RESET_COMPLETED", "User", user.getId(), null);
        return Map.of("message", "Password updated. Sign in again on all devices.");
    }

    // ------------------------------------------------------------ signed-in account settings

    @Transactional
    public Map<String, Object> changePassword(String userId, String organizationId, String currentSessionId,
            AuthRequests.ChangePassword request) {
        if (request.currentPassword().equals(request.newPassword())) {
            throw ApiException.badRequest("Choose a password you have not already used");
        }
        User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Current password is incorrect"));
        requirePassword(user, request.currentPassword());
        user.setPasswordHash(passwords.encode(request.newPassword()));
        users.save(user);
        sessions.deleteOthersForUser(userId, currentSessionId);
        otpChallenges.retireAllOpenForUser(userId, Instant.now());
        audit.record(organizationId, userId, "PASSWORD_CHANGED", "User", userId, null);
        return Map.of("message", "Password changed. Other signed-in devices were securely disconnected.");
    }

    @Transactional(readOnly = true)
    public Map<String, Object> mfaStatus(String userId) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Authenticated account is unavailable"));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("mfaEnabled", user.isMfaEnabled());
        body.put("emailVerifiedAt", user.getEmailVerifiedAt());
        return body;
    }

    @Transactional
    public Map<String, Object> setMfa(String userId, String organizationId, AuthRequests.MfaPreference request) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Current password is incorrect"));
        requirePassword(user, request.currentPassword());
        boolean enabled = request.enabled();
        user.setMfaEnabled(enabled);
        users.save(user);
        otpChallenges.retireAllOpenForUser(userId, Instant.now());
        Organization organization = organizations.findById(organizationId).orElseThrow();
        String firstName = employees.findByUserId(userId).map(Employee::getFirstName).orElse("there");
        queueMail(organizationId, user.getEmail(), "SECURITY_NOTICE",
                "CitiSphere two-step verification " + (enabled ? "enabled" : "disabled"),
                Map.of("firstName", firstName, "organizationName", organization.getName(), "action",
                        "Two-step verification was " + (enabled ? "enabled" : "disabled") + " for your account."));
        audit.record(organizationId, userId, enabled ? "MFA_ENABLED" : "MFA_DISABLED", "User", userId, null);
        return Map.of("mfaEnabled", enabled);
    }

    // ------------------------------------------------------------ email verification

    @Transactional(noRollbackFor = ApiException.class)
    public Map<String, Object> requestEmailVerification(String userId, String organizationId) {
        User user = activeUser(userId, organizationId);
        Map<String, Object> body = new LinkedHashMap<>();
        if (user.getEmailVerifiedAt() != null) {
            body.put("alreadyVerified", true);
            body.put("emailVerifiedAt", user.getEmailVerifiedAt());
            body.put("message", "Email is already verified.");
            return body;
        }
        OtpService.Issued issued = otp.issue(recipientFor(user, organizationId), OtpPurpose.EMAIL_VERIFICATION, false);
        body.put("alreadyVerified", false);
        body.put("challengeToken", issued.challengeToken());
        body.put("expiresAt", issued.expiresAt());
        body.put("resendAvailableAt", issued.resendAvailableAt());
        body.put("message", "A verification code has been queued for delivery.");
        return body;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Map<String, Object> resendEmailVerification(String userId, String organizationId,
            AuthRequests.ResendCode request) {
        String invalid = "Email verification challenge is invalid or expired";
        OtpChallenge challenge = otp.find(request.challengeToken(), OtpPurpose.EMAIL_VERIFICATION)
                .orElseThrow(() -> ApiException.unauthorized(invalid));
        User user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized(invalid));
        if (!userId.equals(challenge.getUserId()) || !organizationId.equals(challenge.getOrganizationId())
                || user.getEmailVerifiedAt() != null) {
            throw ApiException.unauthorized(invalid);
        }
        OtpService.Issued issued = otp.issue(recipientFor(user, organizationId), OtpPurpose.EMAIL_VERIFICATION, true);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("challengeToken", issued.challengeToken());
        body.put("expiresAt", issued.expiresAt());
        body.put("resendAvailableAt", issued.resendAvailableAt());
        body.put("message", "A new email verification code has been queued.");
        return body;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Map<String, Object> verifyEmail(String userId, String organizationId, AuthRequests.VerifyCode request) {
        User user = users.findById(userId)
                .filter(u -> organizationId.equals(u.getOrganizationId()))
                .orElseThrow(() -> ApiException.unauthorized("Authenticated account is unavailable"));
        OtpChallenge challenge = otp.verify(request.challengeToken(), request.code(), OtpPurpose.EMAIL_VERIFICATION,
                userId, organizationId);
        otp.consume(challenge);
        Instant verifiedAt = Instant.now();
        user.setEmailVerifiedAt(verifiedAt);
        users.save(user);
        audit.record(organizationId, userId, "OTP_VERIFICATION_SUCCEEDED", "OtpChallenge", challenge.getId(),
                Map.of("purpose", "EMAIL_VERIFICATION"));
        audit.record(organizationId, userId, "EMAIL_VERIFIED", "User", userId, null);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("alreadyVerified", false);
        body.put("emailVerifiedAt", verifiedAt);
        body.put("message", "Email verified.");
        return body;
    }

    // ------------------------------------------------------------ invitations

    @Transactional(readOnly = true)
    public Map<String, Object> invitation(String token) {
        Invitation invitation = pendingInvitation(token);
        Organization organization = organizations.findById(invitation.getOrganizationId()).orElseThrow();
        String firstName = users.findByOrganizationIdAndEmail(invitation.getOrganizationId(), invitation.getEmail())
                .flatMap(u -> employees.findByUserId(u.getId())).map(Employee::getFirstName).orElse("");
        Map<String, Object> org = new LinkedHashMap<>();
        org.put("name", organization.getName());
        org.put("primaryColor", organization.getPrimaryColor());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("email", invitation.getEmail());
        body.put("firstName", firstName);
        body.put("organization", org);
        body.put("expiresAt", invitation.getExpiresAt());
        return body;
    }

    @Transactional
    public Map<String, Object> activate(AuthRequests.Activate request) {
        String unavailable = "Invitation account is unavailable";
        Invitation invitation = pendingInvitation(request.token());
        User user = users.findByOrganizationIdAndEmail(invitation.getOrganizationId(), invitation.getEmail())
                .orElseThrow(() -> ApiException.badRequest(unavailable));
        Employee employee = employees.findByUserId(user.getId())
                .orElseThrow(() -> ApiException.badRequest(unavailable));
        if (employee.getStatus() == EmployeeStatus.OFFBOARDED || user.getStatus() == UserStatus.SUSPENDED) {
            throw ApiException.badRequest(unavailable);
        }
        Instant activatedAt = Instant.now();
        String hash = passwords.encode(request.password());
        if (invitations.accept(invitation.getId(), activatedAt, InvitationStatus.ACCEPTED,
                InvitationStatus.PENDING) != 1) {
            throw ApiException.badRequest("Activation link is invalid or expired");
        }
        user.setPasswordHash(hash);
        user.setStatus(UserStatus.ACTIVE);
        user.setEmailVerifiedAt(activatedAt);
        users.save(user);
        if (employee.getStatus() == EmployeeStatus.PREBOARDING && !employee.getJoinedAt().isAfter(activatedAt)) {
            startEmployment(invitation.getOrganizationId(), user, employee, activatedAt);
        }
        audit.record(invitation.getOrganizationId(), user.getId(), "ACCOUNT_ACTIVATED", "User", user.getId(), null);
        return Map.of("message", "Account activated. You can now log in.");
    }

    // ------------------------------------------------------------ helpers

    private void startEmployment(String organizationId, User user, Employee employee, Instant at) {
        Map<String, Object> before = placement(employee);
        employee.setStatus(EmployeeStatus.ACTIVE);
        employees.save(employee);
        EmployeeChange change = new EmployeeChange();
        change.setOrganizationId(organizationId);
        change.setEmployeeId(employee.getId());
        change.setActorUserId(user.getId());
        change.setChangeType("STATUS");
        change.setReason("Account invitation activated");
        change.setBefore(mapper.valueToTree(before));
        change.setAfter(mapper.valueToTree(placement(employee)));
        change.setEffectiveAt(at);
        changes.save(change);

        String departmentName = Optional.ofNullable(employee.getDepartmentId()).flatMap(departments::findById)
                .map(Department::getName).orElse(null);
        String teamName = Optional.ofNullable(employee.getTeamId()).flatMap(teams::findById)
                .map(Team::getName).orElse(null);
        EmployeeWorkforceFact fact = new EmployeeWorkforceFact();
        fact.setOrganizationId(organizationId);
        fact.setEmployeeId(employee.getId());
        fact.setEventType(WorkforceHistoryEventType.STATUS_CHANGE);
        fact.setStatus(EmployeeStatus.ACTIVE);
        fact.setActive(true);
        fact.setDepartmentId(employee.getDepartmentId());
        fact.setDepartmentName(departmentName);
        fact.setTeamId(employee.getTeamId());
        fact.setTeamName(teamName);
        fact.setPreviousStatus(EmployeeStatus.PREBOARDING);
        fact.setPreviousDepartmentId(employee.getDepartmentId());
        fact.setPreviousDepartmentName(departmentName);
        fact.setPreviousTeamId(employee.getTeamId());
        fact.setPreviousTeamName(teamName);
        fact.setEffectiveAt(at);
        fact.setSource("INVITATION_ACTIVATION");
        fact.setSourceKey("employee-change:" + change.getId() + ":activation");
        fact.setRecordedByUserId(user.getId());
        facts.save(fact);
    }

    private static Map<String, Object> placement(Employee employee) {
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("status", employee.getStatus().name());
        state.put("departmentId", employee.getDepartmentId());
        state.put("teamId", employee.getTeamId());
        return state;
    }

    private Invitation pendingInvitation(String token) {
        String invalid = "Activation link is invalid or expired";
        Invitation invitation = invitations.findByTokenHash(SessionTokens.sha256Hex(token))
                .orElseThrow(() -> ApiException.badRequest(invalid));
        boolean orgActive = organizations.findById(invitation.getOrganizationId())
                .map(o -> o.getStatus() == OrganizationStatus.ACTIVE).orElse(false);
        if (!orgActive || invitation.getStatus() != InvitationStatus.PENDING
                || !invitation.getExpiresAt().isAfter(Instant.now())) {
            throw ApiException.badRequest(invalid);
        }
        return invitation;
    }

    private record Eligible(Organization organization, User user, Employee employee) {
    }

    private Optional<Eligible> findEligible(String organizationSlug, String email) {
        Optional<Organization> organization = organizations.findBySlug(organizationSlug.trim().toLowerCase())
                .filter(o -> o.getStatus() == OrganizationStatus.ACTIVE);
        if (organization.isEmpty()) {
            return Optional.empty();
        }
        return users.findByOrganizationIdAndEmail(organization.get().getId(), email.trim().toLowerCase())
                .filter(u -> u.getStatus() == UserStatus.ACTIVE && u.getPasswordHash() != null)
                .flatMap(u -> employees.findByUserId(u.getId()).filter(AccountService::isWorking)
                        .map(emp -> new Eligible(organization.get(), u, emp)));
    }

    private Optional<Eligible> eligibleByUserId(String userId) {
        return users.findById(userId).filter(u -> u.getStatus() == UserStatus.ACTIVE).flatMap(u ->
                organizations.findById(u.getOrganizationId()).filter(o -> o.getStatus() == OrganizationStatus.ACTIVE)
                        .flatMap(o -> employees.findByUserId(userId).filter(AccountService::isWorking)
                                .map(emp -> new Eligible(o, u, emp))));
    }

    private static boolean isWorking(Employee employee) {
        return employee.getStatus() == EmployeeStatus.ACTIVE || employee.getStatus() == EmployeeStatus.LEAVE_OF_ABSENCE;
    }

    private static OtpService.Recipient recipient(Eligible e) {
        return new OtpService.Recipient(e.organization().getId(), e.user().getId(), e.user().getEmail(),
                e.employee().getFirstName(), e.organization().getName());
    }

    private OtpService.Recipient recipientFor(User user, String organizationId) {
        String name = organizations.findById(organizationId).map(Organization::getName).orElse("");
        String first = employees.findByUserId(user.getId()).map(Employee::getFirstName).orElse("there");
        return new OtpService.Recipient(organizationId, user.getId(), user.getEmail(), first, name);
    }

    private User activeUser(String userId, String organizationId) {
        return users.findById(userId)
                .filter(u -> organizationId.equals(u.getOrganizationId()) && u.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> ApiException.unauthorized("Authenticated account is unavailable"));
    }

    private void requirePassword(User user, String password) {
        if (user.getPasswordHash() == null || !passwords.matches(password, user.getPasswordHash())) {
            throw ApiException.unauthorized("Current password is incorrect");
        }
    }

    private PasswordResetToken saveResetToken(String organizationId, String userId, String token, Instant expiresAt) {
        PasswordResetToken entry = new PasswordResetToken();
        entry.setOrganizationId(organizationId);
        entry.setUserId(userId);
        entry.setTokenHash(SessionTokens.sha256Hex(token));
        entry.setExpiresAt(expiresAt);
        return resetTokens.save(entry);
    }

    private void queueMail(String organizationId, String recipient, String template, String subject,
            Map<String, ?> payload) {
        EmailOutbox mail = new EmailOutbox();
        mail.setOrganizationId(organizationId);
        mail.setRecipient(recipient);
        mail.setTemplate(template);
        mail.setSubject(subject);
        mail.setPayload(mapper.valueToTree(payload));
        outbox.save(mail);
    }

    private Map<String, Object> resendDecoy(String token, long issuedAtMillis) {
        long now = System.currentTimeMillis();
        if (now - issuedAtMillis >= OtpService.TTL.toMillis() || decoys.isConsumed(token)) {
            throw ApiException.unauthorized(RESET_INVALID);
        }
        long waitMillis = issuedAtMillis + OtpService.RESEND_COOLDOWN.toMillis() - now;
        if (waitMillis > 0) {
            throw ApiException.tooManyRequests("Please wait before requesting another code",
                    (int) Math.ceil(waitMillis / 1000.0));
        }
        if (!decoys.consume(token, issuedAtMillis + OtpService.TTL.toMillis())) {
            throw ApiException.unauthorized(RESET_INVALID);
        }
        Instant at = Instant.ofEpochMilli(now);
        return resetCodeBody("A new password reset code has been queued.", decoys.create(),
                at.plus(OtpService.TTL), at.plus(OtpService.RESEND_COOLDOWN));
    }

    private static Map<String, Object> resetCodeBody(String message, String challengeToken, Instant expiresAt,
            Instant resendAvailableAt) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", message);
        body.put("challengeToken", challengeToken);
        body.put("expiresAt", expiresAt);
        body.put("resendAvailableAt", resendAvailableAt);
        return body;
    }

    private String firstOrigin() {
        String configured = properties.webOrigins();
        if (configured == null || configured.isBlank()) {
            return "http://localhost:3000";
        }
        return configured.split(",")[0].trim();
    }

    private static String orThere(String value) {
        return value == null || value.isBlank() ? "there" : value;
    }
}
