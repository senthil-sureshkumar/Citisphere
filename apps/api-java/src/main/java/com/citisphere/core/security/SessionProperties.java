package com.citisphere.core.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "citisphere.session")
public record SessionProperties(String cookieName, Duration ttl, boolean secureCookie, String webOrigins) {

    public SessionProperties {
        if (cookieName == null || cookieName.isBlank()) {
            cookieName = "citisphere_session";
        }
        if (ttl == null) {
            ttl = Duration.ofDays(7);
        }
    }
}
