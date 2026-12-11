package com.citisphere.core.ratelimit;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Fixed-window per-address limiter (default 120 requests a minute, tighter on sign-in and public forms). */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000;
    private static final Map<String, Integer> LIMITS = Map.ofEntries(
            Map.entry("POST /auth/login", 8),
            Map.entry("POST /auth/login/verify", 8),
            Map.entry("POST /auth/login/resend", 3),
            Map.entry("POST /auth/activate", 8),
            Map.entry("GET /auth/invitations/", 20),
            Map.entry("POST /auth/forgot-password", 5),
            Map.entry("POST /auth/password-reset/request", 5),
            Map.entry("POST /auth/password-reset/resend", 3),
            Map.entry("POST /auth/password-reset/verify", 8),
            Map.entry("POST /auth/email-verification/request", 3),
            Map.entry("POST /auth/email-verification/resend", 3),
            Map.entry("POST /auth/email-verification/verify", 8),
            Map.entry("POST /access-requests", 3),
            Map.entry("POST /platform/auth/login", 6));

    private final int defaultLimit;
    private final Map<String, long[]> windows = new ConcurrentHashMap<>();

    public RateLimitFilter() {
        int configured;
        try {
            configured = Integer.parseInt(System.getenv().getOrDefault("THROTTLE_DEFAULT_LIMIT", ""));
        } catch (NumberFormatException e) {
            configured = 0;
        }
        this.defaultLimit = configured > 0 ? configured : 120;
    }

    private int limitFor(String method, String path) {
        Integer exact = LIMITS.get(method + " " + path);
        if (exact != null) return exact;
        for (var e : LIMITS.entrySet()) if (e.getKey().endsWith("/") && (method + " " + path).startsWith(e.getKey())) return e.getValue();
        return defaultLimit;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String path = request.getServletPath() == null || request.getServletPath().isEmpty() ? request.getRequestURI().replaceFirst("^" + request.getContextPath(), "") : request.getServletPath();
        if (path.equals("/health") || path.equals("/ready")) {
            chain.doFilter(request, response);
            return;
        }
        int limit = limitFor(request.getMethod(), path);
        boolean strict = limit != defaultLimit || LIMITS.containsKey(request.getMethod() + " " + path);
        String key = request.getRemoteAddr() + (strict ? "|" + request.getMethod() + " " + path : "|*");
        long now = System.currentTimeMillis();
        long[] w = windows.compute(key, (k, v) -> v == null || now - v[0] >= WINDOW_MS ? new long[] {now, 1} : new long[] {v[0], v[1] + 1});
        if (windows.size() > 50_000) windows.entrySet().removeIf(e -> now - e.getValue()[0] >= WINDOW_MS);
        if (w[1] > limit) {
            long retry = Math.max(1, (WINDOW_MS - (now - w[0]) + 999) / 1000);
            response.setStatus(429);
            response.setHeader("Retry-After", String.valueOf(retry));
            response.setContentType("application/json");
            response.getOutputStream().write(("{\"statusCode\":429,\"message\":\"Too many requests\",\"error\":\"Too Many Requests\",\"retryAfterSeconds\":" + retry + "}").getBytes(StandardCharsets.UTF_8));
            return;
        }
        chain.doFilter(request, response);
    }
}
