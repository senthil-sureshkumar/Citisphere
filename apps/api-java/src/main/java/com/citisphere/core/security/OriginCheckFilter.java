package com.citisphere.core.security;

import com.citisphere.core.common.ApiExceptionHandlerBodies;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Cookie sessions are only accepted for state-changing requests that come from the configured web origins. */
@Component
public class OriginCheckFilter extends OncePerRequestFilter {

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private final boolean enforce;
    private final List<String> allowed;
    private final ObjectMapper mapper;

    public OriginCheckFilter(SessionProperties properties, ObjectMapper mapper) {
        this.enforce = properties.secureCookie();
        this.allowed = properties.webOrigins() == null ? List.of()
                : Arrays.stream(properties.webOrigins().split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        this.mapper = mapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (enforce && !SAFE_METHODS.contains(request.getMethod())) {
            String origin = request.getHeader("Origin");
            if (origin == null || !allowed.contains(origin)) {
                response.setStatus(HttpStatus.FORBIDDEN.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                mapper.writeValue(response.getOutputStream(),
                        ApiExceptionHandlerBodies.of(HttpStatus.FORBIDDEN, "Request origin is not allowed"));
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
