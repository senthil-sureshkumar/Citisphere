package com.citisphere.core.security;

import com.citisphere.core.common.ApiException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Access to the authenticated caller from services and controllers. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static AuthContext require() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthContext context) {
            return context;
        }
        throw ApiException.unauthorized("Authentication required");
    }
}
