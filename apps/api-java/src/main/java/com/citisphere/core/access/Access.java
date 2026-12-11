package com.citisphere.core.access;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import java.util.EnumSet;
import java.util.Set;

/** Same rules, same error messages. */
public final class Access {

    public static final Set<RoleCode> ALL_ROLES = EnumSet.of(RoleCode.EMPLOYEE, RoleCode.HR, RoleCode.EXECUTIVE);

    public enum Kind { SELF, DEPARTMENT, ORGANIZATION }

    public record Scope(Kind kind, RoleCode role, String organizationId, String employeeId, String departmentId) {
    }

    private Access() {
    }

    /** @Roles(...) equivalent: the caller must hold at least one of the roles. */
    public static void requireRole(AuthContext auth, RoleCode... roles) {
        for (AuthContext.RoleView entry : auth.roles()) {
            for (RoleCode role : roles) {
                if (entry.role() == role) return;
            }
        }
        throw ApiException.forbidden("Your role cannot perform this action");
    }

    /** The signed-in user, who must be organization-wide HR. */
    public static AuthContext currentHr() {
        AuthContext auth = CurrentUser.require();
        requireRole(auth, RoleCode.HR);
        requireOrganizationHr(auth);
        return auth;
    }

    public static Scope resolve(AuthContext auth) {
        return resolve(auth, ALL_ROLES);
    }

    public static Scope resolve(AuthContext auth, Set<RoleCode> allowed) {
        if (auth.organizationId() == null || auth.employeeId() == null) {
            throw ApiException.forbidden("Authenticated organization scope is incomplete");
        }
        var assignments = auth.roles().stream().filter(entry -> allowed.contains(entry.role())).toList();
        for (var entry : assignments) {
            if (entry.role() == RoleCode.HR && entry.scope() == ScopeType.ORGANIZATION) {
                return new Scope(Kind.ORGANIZATION, RoleCode.HR, auth.organizationId(), auth.employeeId(), null);
            }
        }
        for (var entry : assignments) {
            if (entry.role() == RoleCode.EXECUTIVE && entry.scope() == ScopeType.ORGANIZATION) {
                return new Scope(Kind.ORGANIZATION, RoleCode.EXECUTIVE, auth.organizationId(), auth.employeeId(), null);
            }
        }
        for (var entry : assignments) {
            if (entry.role() == RoleCode.EXECUTIVE && entry.scope() == ScopeType.DEPARTMENT) {
                if (entry.departmentId() == null) {
                    throw ApiException.forbidden("Department scope requires an assigned department");
                }
                return new Scope(Kind.DEPARTMENT, RoleCode.EXECUTIVE, auth.organizationId(), auth.employeeId(),
                        entry.departmentId());
            }
        }
        for (var entry : assignments) {
            if (entry.role() == RoleCode.EMPLOYEE && entry.scope() == ScopeType.SELF) {
                return new Scope(Kind.SELF, RoleCode.EMPLOYEE, auth.organizationId(), auth.employeeId(), null);
            }
        }
        throw ApiException.forbidden("No supported organizational scope is assigned");
    }

    public static boolean isOrganizationHr(AuthContext auth) {
        return auth.roles().stream().anyMatch(e -> e.role() == RoleCode.HR && e.scope() == ScopeType.ORGANIZATION);
    }

    public static Scope requireOrganizationHr(AuthContext auth) {
        if (auth.organizationId() == null || auth.employeeId() == null) {
            throw ApiException.forbidden("Authenticated organization scope is incomplete");
        }
        if (!isOrganizationHr(auth)) throw ApiException.forbidden("Organization HR access is required");
        return new Scope(Kind.ORGANIZATION, RoleCode.HR, auth.organizationId(), auth.employeeId(), null);
    }
}
