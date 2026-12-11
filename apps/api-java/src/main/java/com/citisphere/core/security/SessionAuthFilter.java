package com.citisphere.core.security;

import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.OrganizationStatus;
import com.citisphere.core.domain.Session;
import com.citisphere.core.domain.User;
import com.citisphere.core.domain.UserStatus;
import com.citisphere.core.repository.EmployeeRepository;
import com.citisphere.core.repository.OrganizationRepository;
import com.citisphere.core.repository.RoleAssignmentRepository;
import com.citisphere.core.repository.SessionRepository;
import com.citisphere.core.repository.UserRepository;
import com.citisphere.core.tenant.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Resolves the session cookie into an {@link AuthContext} and the tenant for the request. A request without a
 * valid session simply stays anonymous; the security configuration decides which routes may be anonymous.
 */
@Component
public class SessionAuthFilter extends OncePerRequestFilter {

    private static final Duration LAST_SEEN_REFRESH = Duration.ofMinutes(5);

    private final SessionProperties properties;
    private final SessionRepository sessions;
    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final RoleAssignmentRepository assignments;

    public SessionAuthFilter(SessionProperties properties, SessionRepository sessions,
            OrganizationRepository organizations, UserRepository users, EmployeeRepository employees,
            RoleAssignmentRepository assignments) {
        this.properties = properties;
        this.sessions = sessions;
        this.organizations = organizations;
        this.users = users;
        this.employees = employees;
        this.assignments = assignments;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try {
            readCookie(request).flatMap(this::resolve).ifPresent(context -> {
                var authentication = new UsernamePasswordAuthenticationToken(context, null,
                        context.roles().stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r.role())).toList());
                SecurityContextHolder.getContext().setAuthentication(authentication);
                TenantContext.set(context.organizationId());
            });
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
            SecurityContextHolder.clearContext();
        }
    }

    private Optional<String> readCookie(HttpServletRequest request) {
        if (request.getCookies() == null) {
            return Optional.empty();
        }
        for (Cookie cookie : request.getCookies()) {
            if (cookie.getName().equals(properties.cookieName()) && !cookie.getValue().isBlank()) {
                return Optional.of(cookie.getValue());
            }
        }
        return Optional.empty();
    }

    private Optional<AuthContext> resolve(String token) {
        Instant now = Instant.now();
        Optional<Session> found = sessions.findByTokenHash(SessionTokens.sha256Hex(token));
        if (found.isEmpty() || !found.get().getExpiresAt().isAfter(now)) {
            return Optional.empty();
        }
        Session session = found.get();
        Optional<Organization> organization = organizations.findById(session.getOrganizationId());
        Optional<User> user = users.findById(session.getUserId());
        Optional<Employee> employee = employees.findByUserId(session.getUserId());
        if (organization.isEmpty() || organization.get().getStatus() != OrganizationStatus.ACTIVE
                || user.isEmpty() || user.get().getStatus() != UserStatus.ACTIVE
                || employee.isEmpty() || !isWorking(employee.get())) {
            return Optional.empty();
        }
        if (session.getLastSeenAt().isBefore(now.minus(LAST_SEEN_REFRESH))) {
            touchQuietly(session.getId(), now);
        }
        Employee person = employee.get();
        List<AuthContext.RoleView> roles = assignments.findByUserId(session.getUserId()).stream()
                .map(a -> new AuthContext.RoleView(a.getRole(), a.getScope(), a.getDepartmentId()))
                .toList();
        return Optional.of(new AuthContext(session.getId(), session.getUserId(), session.getOrganizationId(),
                organization.get().getSlug(), person.getId(), person.getDepartmentId(),
                person.getFirstName() + " " + person.getLastName(), user.get().getEmail(), roles));
    }

    static boolean isWorking(Employee employee) {
        return employee.getStatus() == EmployeeStatus.ACTIVE || employee.getStatus() == EmployeeStatus.LEAVE_OF_ABSENCE;
    }

    private void touchQuietly(String sessionId, Instant now) {
        try {
            sessions.touch(sessionId, now);
        } catch (RuntimeException ignored) {
            // A failed refresh must never fail the request.
        }
    }
}
