package com.citisphere.core.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Runtime;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.OrganizationStatus;
import com.citisphere.core.domain.PasswordResetToken;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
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
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

class AccountServiceTest {

    private final OrganizationRepository organizations = mock(OrganizationRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final SessionRepository sessions = mock(SessionRepository.class);
    private final PasswordResetTokenRepository resetTokens = mock(PasswordResetTokenRepository.class);
    private final OtpChallengeRepository otpChallenges = mock(OtpChallengeRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final DecoyChallenges decoys = new DecoyChallenges("a-test-secret-of-reasonable-length");
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private AccountService service;

    @BeforeEach
    void setUp() {
        service = new AccountService(organizations, users, employees, sessions, resetTokens,
                mock(InvitationRepository.class), otpChallenges, mock(EmailOutboxRepository.class),
                mock(DepartmentRepository.class), mock(TeamRepository.class), mock(EmployeeChangeRepository.class),
                mock(EmployeeWorkforceFactRepository.class), mock(OtpService.class), decoys, mock(AuditWriter.class),
                passwords, new ObjectMapper(), new SessionProperties(null, Duration.ofDays(7), false, ""));
    }

    @Test
    void passwordResetCodeRequestForUnknownOrganizationLooksLikeASuccess() {
        when(organizations.findBySlug("nope")).thenReturn(Optional.empty());
        var body = service.requestPasswordResetCode(new AuthRequests.ForgotPassword("nope", "a@b.test"));
        assertThat(body.get("message")).isEqualTo("If that account exists, a password reset code has been queued.");
        assertThat(decoys.issuedAt((String) body.get("challengeToken"))).isPresent();
    }

    @Test
    void resendingAFreshDecoyHitsTheCooldownLikeARealChallenge() {
        String token = decoys.create();
        assertThatThrownBy(() -> service.resendPasswordResetCode(new AuthRequests.ResendCode(token)))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).getRetryAfterSeconds()).isPositive());
    }

    @Test
    void changePasswordRejectsReusingTheSamePassword() {
        assertThatThrownBy(() -> service.changePassword("u1", "o1", "s1",
                new AuthRequests.ChangePassword("same-password-1", "same-password-1")))
                .isInstanceOf(ApiException.class).hasMessage("Choose a password you have not already used");
        verify(sessions, never()).deleteOthersForUser(any(), any());
    }

    @Test
    void changePasswordRequiresTheCurrentPassword() {
        User user = new User();
        user.setPasswordHash("hash");
        when(users.findById("u1")).thenReturn(Optional.of(user));
        when(passwords.matches("wrong-password", "hash")).thenReturn(false);
        assertThatThrownBy(() -> service.changePassword("u1", "o1", "s1",
                new AuthRequests.ChangePassword("wrong-password", "a-brand-new-password")))
                .isInstanceOf(ApiException.class).hasMessage("Current password is incorrect");
    }

    @Test
    void resetLinkThatWasAlreadyUsedIsRejected() {
        PasswordResetToken used = new PasswordResetToken();
        used.setUsedAt(java.time.Instant.now());
        used.setExpiresAt(java.time.Instant.now().plusSeconds(600));
        when(resetTokens.findByTokenHash(any())).thenReturn(Optional.of(used));
        assertThatThrownBy(() -> service.resetPassword(new AuthRequests.ResetPassword("t".repeat(40), "a-brand-new-password")))
                .isInstanceOf(ApiException.class).hasMessage("Password reset link is invalid or expired");
    }

    /** The reset link is a password in itself: it may reach the browser only outside production. */
    @Test
    void forgotPasswordNeverReturnsTheResetLinkInProduction() {
        Organization organization = mock(Organization.class);
        when(organization.getId()).thenReturn("o1");
        when(organization.getName()).thenReturn("Org");
        when(organization.getStatus()).thenReturn(OrganizationStatus.ACTIVE);
        User user = mock(User.class);
        when(user.getId()).thenReturn("u1");
        when(user.getEmail()).thenReturn("a@b.test");
        when(user.getStatus()).thenReturn(UserStatus.ACTIVE);
        when(user.getPasswordHash()).thenReturn("hash");
        Employee employee = mock(Employee.class);
        when(employee.getStatus()).thenReturn(EmployeeStatus.ACTIVE);
        when(organizations.findBySlug("org")).thenReturn(Optional.of(organization));
        when(users.findByOrganizationIdAndEmail("o1", "a@b.test")).thenReturn(Optional.of(user));
        when(employees.findByUserId("u1")).thenReturn(Optional.of(employee));

        // The service above has SECURE_COOKIE off: production mode alone must be enough to hide the link.
        try (var runtime = mockStatic(Runtime.class)) {
            runtime.when(Runtime::isProductionLike).thenReturn(true);
            var body = service.forgotPassword(new AuthRequests.ForgotPassword("org", "a@b.test"));
            assertThat(body).containsOnlyKeys("message");
        }
    }
}
