package com.citisphere.core.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.OrganizationStatus;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.RoleAssignmentRepository;
import com.citisphere.core.repository.SessionRepository;
import com.citisphere.core.repository.UserRepository;
import com.citisphere.core.security.SessionProperties;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {

    private static final AuthService.ClientInfo CLIENT = new AuthService.ClientInfo("127.0.0.1", "test");

    private final OrganizationRepository organizations = mock(OrganizationRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final EmployeeRepository employees = mock(EmployeeRepository.class);
    private final RoleAssignmentRepository assignments = mock(RoleAssignmentRepository.class);
    private final SessionRepository sessions = mock(SessionRepository.class);
    private final OtpService otp = mock(OtpService.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private AuthService service;

    private Organization organization;
    private User user;
    private Employee employee;

    @BeforeEach
    void setUp() {
        when(passwords.encode(any())).thenReturn("dummy");
        service = new AuthService(organizations, users, employees, assignments, sessions, otp,
                mock(AuditWriter.class), passwords, new SessionProperties(null, Duration.ofDays(7), false, ""));

        organization = new Organization();
        organization.setId("org1");
        organization.setSlug("acme");
        organization.setName("Acme");
        organization.setStatus(OrganizationStatus.ACTIVE);
        user = new User();
        user.setId("user1");
        user.setOrganizationId("org1");
        user.setEmail("a@acme.test");
        user.setPasswordHash("hash");
        user.setStatus(UserStatus.ACTIVE);
        employee = new Employee();
        employee.setId("emp1");
        employee.setFirstName("Ada");
        employee.setLastName("Lovelace");
        employee.setStatus(EmployeeStatus.ACTIVE);

        when(organizations.findBySlug("acme")).thenReturn(Optional.of(organization));
        when(users.findByOrganizationIdAndEmail("org1", "a@acme.test")).thenReturn(Optional.of(user));
        when(employees.findByUserId("user1")).thenReturn(Optional.of(employee));
        when(assignments.findByUserId("user1")).thenReturn(List.of());
    }

    private AuthRequests.Login request(String password) {
        return new AuthRequests.Login("Acme ", "A@acme.test", password);
    }

    @Test
    void unknownOrganizationGetsTheGenericMessage() {
        when(organizations.findBySlug("acme")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.login(request("correct-password"), CLIENT))
                .isInstanceOf(ApiException.class).hasMessage("Invalid organization or credentials");
    }

    @Test
    void wrongPasswordCountsAsAFailureAndLocksOnTheFifth() {
        when(passwords.matches("wrong-password", "hash")).thenReturn(false);
        user.setFailedLoginAttempts(4);
        assertThatThrownBy(() -> service.login(request("wrong-password"), CLIENT))
                .isInstanceOf(ApiException.class).hasMessage("Invalid organization or credentials");
        assertThat(user.getFailedLoginAttempts()).isZero();
        assertThat(user.getLockedUntil()).isAfter(Instant.now());
    }

    @Test
    void lockedAccountRejectsEvenTheCorrectPasswordWithoutExtendingTheLock() {
        Instant lock = Instant.now().plusSeconds(600);
        user.setLockedUntil(lock);
        when(passwords.matches("correct-password", "hash")).thenReturn(true);
        assertThatThrownBy(() -> service.login(request("correct-password"), CLIENT))
                .isInstanceOf(ApiException.class);
        assertThat(user.getLockedUntil()).isEqualTo(lock);
        verify(sessions, never()).save(any());
    }

    @Test
    void mfaUsersReceiveAChallengeInsteadOfASession() {
        user.setMfaEnabled(true);
        when(passwords.matches("correct-password", "hash")).thenReturn(true);
        when(otp.issue(any(), any(), org.mockito.ArgumentMatchers.anyBoolean()))
                .thenReturn(new OtpService.Issued("token", Instant.now(), Instant.now()));
        Object result = service.login(request("correct-password"), CLIENT);
        assertThat(result).isInstanceOf(AuthResults.MfaChallenge.class);
        verify(sessions, never()).save(any());
    }

    @Test
    void successfulLoginCreatesASessionAndResetsTheFailureCounter() {
        user.setFailedLoginAttempts(3);
        when(passwords.matches("correct-password", "hash")).thenReturn(true);
        Object result = service.login(request("correct-password"), CLIENT);
        assertThat(result).isInstanceOf(AuthResults.SignedIn.class);
        assertThat(user.getFailedLoginAttempts()).isZero();
        verify(sessions).save(any());
    }
}
