package com.citisphere.core.config;

import com.citisphere.core.common.ApiExceptionHandlerBodies;
import com.citisphere.core.security.OriginCheckFilter;
import com.citisphere.core.security.SessionAuthFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;

@Configuration
public class SecurityConfig {

    /** Routes that work without a session; everything else needs the session cookie. */
    private static final String[] PUBLIC_POST = {
        "/auth/login", "/auth/login/verify", "/auth/login/resend", "/auth/activate", "/auth/forgot-password",
        "/auth/reset-password", "/auth/password-reset/**", "/access-requests", "/platform/**"
    };

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, SessionAuthFilter sessionFilter,
            OriginCheckFilter originFilter, ObjectMapper mapper) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable) // replaced by the origin check below
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(originFilter, BasicAuthenticationFilter.class)
                .addFilterAfter(sessionFilter, OriginCheckFilter.class)
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, PUBLIC_POST).permitAll()
                        .requestMatchers(HttpMethod.GET, "/auth/invitations/*", "/health", "/health/**", "/ready", "/metrics", "/subscriptions/plans").permitAll()
                        .requestMatchers("/platform/**").permitAll() // the platform controller authorizes with its own operator token
                        .requestMatchers(HttpMethod.POST, "/access-requests").permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(e -> e.authenticationEntryPoint((request, response, ex) -> {
                    response.setStatus(HttpStatus.UNAUTHORIZED.value());
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    mapper.writeValue(response.getOutputStream(),
                            ApiExceptionHandlerBodies.of(HttpStatus.UNAUTHORIZED, "Authentication required"));
                }));
        return http.build();
    }

    // The filters belong to the security chain only; stop Boot from also registering them as plain servlet filters.
    @Bean
    FilterRegistrationBean<SessionAuthFilter> sessionFilterRegistration(SessionAuthFilter filter) {
        FilterRegistrationBean<SessionAuthFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    FilterRegistrationBean<OriginCheckFilter> originFilterRegistration(OriginCheckFilter filter) {
        FilterRegistrationBean<OriginCheckFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    /** Same Argon2id parameters as the argon2 npm package, so existing password hashes keep verifying. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new Argon2PasswordEncoder(16, 32, 4, 65_536, 3);
    }
}
