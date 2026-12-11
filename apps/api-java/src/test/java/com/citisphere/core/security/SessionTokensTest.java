package com.citisphere.core.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SessionTokensTest {

    @Test
    void sha256HexMatchesKnownDigest() {
        assertThat(SessionTokens.sha256Hex("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void randomTokensAreUrlSafeAndDistinct() {
        String first = SessionTokens.randomToken(48);
        assertThat(first).hasSize(64).matches("[A-Za-z0-9_-]+");
        assertThat(SessionTokens.randomToken(48)).isNotEqualTo(first);
    }

    @Test
    void codesAreSixDigits() {
        for (int i = 0; i < 200; i++) {
            assertThat(SessionTokens.sixDigitCode()).matches("\\d{6}");
        }
    }
}
