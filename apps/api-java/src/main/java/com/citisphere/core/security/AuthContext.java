package com.citisphere.core.security;

import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import java.util.List;

/** Who is calling, resolved from the session cookie. Serialised as-is by GET /auth/me. */
public record AuthContext(
        String sessionId,
        String userId,
        String organizationId,
        String organizationSlug,
        String employeeId,
        String departmentId,
        String displayName,
        String email,
        List<RoleView> roles) {

    public record RoleView(RoleCode role, ScopeType scope, String departmentId) {
    }
}
