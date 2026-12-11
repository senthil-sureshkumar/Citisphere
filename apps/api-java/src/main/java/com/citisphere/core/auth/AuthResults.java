package com.citisphere.core.auth;

import java.time.Instant;
import java.util.List;

/** Response shapes of the auth routes. */
public final class AuthResults {

    private AuthResults() {
    }

    public record UserView(String id, String organizationId, String organizationSlug, String email,
            String employeeId, String displayName, List<RoleView> roles) {
    }

    public record RoleView(String role, String scope, String departmentId) {
    }

    public record MfaChallenge(boolean mfaRequired, String challengeToken, Instant expiresAt,
            Instant resendAvailableAt) {
    }

    /** Result of a completed sign-in; the controller turns the token into the session cookie. */
    public record SignedIn(String token, Instant expiresAt, UserView user, String sessionId) {
    }

    public record SessionView(String id, Instant createdAt, Instant lastSeenAt, Instant expiresAt, String ipAddress,
            String userAgent, boolean current) {
    }
}
