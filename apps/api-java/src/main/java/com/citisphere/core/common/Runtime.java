package com.citisphere.core.common;

/** Anything that is not plainly local development is treated as production-like. */
public final class Runtime {

    private Runtime() {
    }

    public static boolean isProductionLike() {
        String env = System.getenv("APP_ENV");
        if (env == null) env = System.getenv("NODE_ENV");
        env = env == null ? "" : env.trim().toLowerCase();
        return !(env.isEmpty() || env.equals("development") || env.equals("test"));
    }

    public static String webOrigin() {
        String origin = System.getenv("WEB_ORIGIN");
        if (origin == null || origin.isBlank()) origin = "http://localhost:3000";
        return origin.split(",")[0].trim();
    }
}
