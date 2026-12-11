package com.citisphere.core.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Base64;
import org.junit.jupiter.api.Test;

class DecoyChallengesTest {

    private final DecoyChallenges decoys = new DecoyChallenges("a-test-secret-of-reasonable-length");

    @Test
    void looksLikeARealChallengeToken() {
        String token = decoys.create();
        assertThat(Base64.getUrlDecoder().decode(token)).hasSize(32);
        assertThat(token).matches("[A-Za-z0-9_-]+");
    }

    @Test
    void recognisesItsOwnTokensOnly() {
        assertThat(decoys.issuedAt(decoys.create())).isPresent();
        assertThat(decoys.issuedAt("x".repeat(43))).isEmpty();
        assertThat(decoys.issuedAt("not base64 !")).isEmpty();
        assertThat(new DecoyChallenges("another-secret-another-secret-1234").issuedAt(decoys.create())).isEmpty();
    }

    @Test
    void aDecoyCanOnlyBeConsumedOnce() {
        String token = decoys.create();
        long expiry = System.currentTimeMillis() + 60_000;
        assertThat(decoys.isConsumed(token)).isFalse();
        assertThat(decoys.consume(token, expiry)).isTrue();
        assertThat(decoys.isConsumed(token)).isTrue();
        assertThat(decoys.consume(token, expiry)).isFalse();
    }
}
