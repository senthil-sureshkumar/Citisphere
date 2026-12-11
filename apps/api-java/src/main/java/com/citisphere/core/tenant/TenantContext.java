package com.citisphere.core.tenant;

import java.util.Optional;

/** Holds the current request's organization id. Set by the session filter, cleared when the request ends. */
public final class TenantContext {

    private static final ThreadLocal<String> CURRENT = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(String organizationId) {
        CURRENT.set(organizationId);
    }

    public static Optional<String> get() {
        return Optional.ofNullable(CURRENT.get());
    }

    public static void clear() {
        CURRENT.remove();
    }
}
