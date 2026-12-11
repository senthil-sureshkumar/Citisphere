package com.citisphere.core.auth;

import com.citisphere.core.security.SessionTokens;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.OptionalLong;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Challenge tokens handed out for accounts that do not exist. They have the same length and alphabet as real
 * ones (32 bytes, base64url) but verify themselves with an HMAC, so no row is needed. Because a stateless token
 * cannot be "used", resent decoys are remembered until they expire.
 */
@Component
class DecoyChallenges {

    private static final int TOKEN_BYTES = 32;
    private static final int MAC_BYTES = 24;

    private final byte[] secret;
    private final Map<String, Long> consumed = new ConcurrentHashMap<>();

    DecoyChallenges(@Value("${citisphere.platform-token-secret:}") String configuredSecret) {
        if (configuredSecret == null || configuredSecret.isBlank()) {
            secret = new byte[32];
            new SecureRandom().nextBytes(secret);
        } else {
            secret = configuredSecret.getBytes(StandardCharsets.UTF_8);
        }
    }

    String create() {
        byte[] issuedAt = ByteBuffer.allocate(8).putLong(Instant.now().toEpochMilli()).array();
        byte[] token = new byte[TOKEN_BYTES];
        System.arraycopy(issuedAt, 0, token, 0, 8);
        System.arraycopy(mac(issuedAt), 0, token, 8, MAC_BYTES);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(token);
    }

    /** Issue time in epoch millis when the token is a genuine decoy, empty otherwise. */
    OptionalLong issuedAt(String token) {
        byte[] raw;
        try {
            raw = Base64.getUrlDecoder().decode(token);
        } catch (IllegalArgumentException e) {
            return OptionalLong.empty();
        }
        if (raw.length != TOKEN_BYTES) {
            return OptionalLong.empty();
        }
        byte[] issuedAt = Arrays.copyOfRange(raw, 0, 8);
        byte[] presented = Arrays.copyOfRange(raw, 8, TOKEN_BYTES);
        if (!MessageDigest.isEqual(presented, mac(issuedAt))) {
            return OptionalLong.empty();
        }
        return OptionalLong.of(ByteBuffer.wrap(issuedAt).getLong());
    }

    boolean isConsumed(String token) {
        Long expiry = consumed.get(SessionTokens.sha256Hex(token));
        return expiry != null && expiry > System.currentTimeMillis();
    }

    /** Marks a decoy as used; returns false if it was already used. */
    boolean consume(String token, long expiresAtMillis) {
        long now = System.currentTimeMillis();
        consumed.values().removeIf(expiry -> expiry <= now);
        return consumed.putIfAbsent(SessionTokens.sha256Hex(token), expiresAtMillis) == null;
    }

    private byte[] mac(byte[] issuedAt) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            mac.update("otp-decoy:".getBytes(StandardCharsets.UTF_8));
            mac.update(issuedAt);
            return Arrays.copyOf(mac.doFinal(), MAC_BYTES);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 is always available", e);
        }
    }
}
