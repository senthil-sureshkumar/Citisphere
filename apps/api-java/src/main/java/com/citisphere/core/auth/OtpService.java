package com.citisphere.core.auth;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.domain.EmailOutbox;
import com.citisphere.core.domain.OtpChallenge;
import com.citisphere.core.domain.OtpPurpose;
import com.citisphere.core.repository.EmailOutboxRepository;
import com.citisphere.core.repository.OtpChallengeRepository;
import com.citisphere.core.security.SessionTokens;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issues and checks the six-digit email codes used for login verification. Codes and challenge tokens are only
 * stored as sha256 digests, and failed guesses count across recent challenges so a new code never resets the budget.
 */
@Service
public class OtpService {

    static final Duration TTL = Duration.ofMinutes(10);
    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    static final int MAX_ATTEMPTS = 5;
    private static final Duration GUESS_WINDOW = Duration.ofHours(1);
    private static final int MAX_GUESSES_PER_WINDOW = 15;
    private static final String INVALID = "Verification code is invalid or expired";

    private final OtpChallengeRepository challenges;
    private final EmailOutboxRepository outbox;
    private final AuditWriter audit;
    private final ObjectMapper mapper;

    public OtpService(OtpChallengeRepository challenges, EmailOutboxRepository outbox, AuditWriter audit,
            ObjectMapper mapper) {
        this.challenges = challenges;
        this.outbox = outbox;
        this.audit = audit;
        this.mapper = mapper;
    }

    public record Recipient(String organizationId, String userId, String email, String firstName,
            String organizationName) {
    }

    public record Issued(String challengeToken, Instant expiresAt, Instant resendAvailableAt) {
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Issued issue(Recipient to, OtpPurpose purpose, boolean resent) {
        Instant now = Instant.now();
        challenges.findFirstByOrganizationIdAndUserIdAndPurposeAndUsedAtIsNullOrderByLastSentAtDesc(
                to.organizationId(), to.userId(), purpose).ifPresent(latest -> {
                    long wait = latest.getLastSentAt().plus(RESEND_COOLDOWN).getEpochSecond() - now.getEpochSecond();
                    if (wait > 0) {
                        throw ApiException.tooManyRequests("Please wait before requesting another code", (int) wait);
                    }
                });
        long recentGuesses = challenges.recentAttempts(to.organizationId(), to.userId(), purpose,
                now.minus(GUESS_WINDOW));
        if (recentGuesses >= MAX_GUESSES_PER_WINDOW) {
            throw ApiException.tooManyRequests("Too many incorrect codes. Please try again later.",
                    (int) GUESS_WINDOW.toSeconds());
        }

        String token = SessionTokens.randomToken(32);
        String code = SessionTokens.sixDigitCode();
        Instant expiresAt = now.plus(TTL);
        try {
            challenges.retireOpen(to.organizationId(), to.userId(), purpose, now, now.minus(RESEND_COOLDOWN));
            OtpChallenge challenge = new OtpChallenge();
            challenge.setOrganizationId(to.organizationId());
            challenge.setUserId(to.userId());
            challenge.setPurpose(purpose);
            challenge.setChallengeTokenHash(SessionTokens.sha256Hex(token));
            challenge.setCodeHash(codeHash(purpose, token, code));
            challenge.setExpiresAt(expiresAt);
            challenge.setMaxAttempts(MAX_ATTEMPTS);
            challenge.setLastSentAt(now);
            challenges.saveAndFlush(challenge);

            EmailOutbox mail = new EmailOutbox();
            mail.setOrganizationId(to.organizationId());
            mail.setRecipient(to.email());
            mail.setTemplate(templateFor(purpose));
            mail.setSubject(subjectFor(purpose));
            mail.setPayload(mapper.valueToTree(Map.of("firstName", to.firstName(),
                    "organizationName", to.organizationName(), "code", code,
                    "expiresInMinutes", TTL.toMinutes())));
            outbox.save(mail);
            audit.record(to.organizationId(), to.userId(), resent ? "OTP_RESENT" : "OTP_REQUESTED",
                    "OtpChallenge", challenge.getId(), Map.of("purpose", purpose.name()));
        } catch (DataIntegrityViolationException e) {
            // A racing request's challenge is still inside its cooldown and wins on the partial unique index.
            throw ApiException.tooManyRequests("Please wait before requesting another code", 1);
        }
        return new Issued(token, expiresAt, now.plus(RESEND_COOLDOWN));
    }

    /**
     * Checks the code; claims the guess first so parallel requests cannot exceed the attempt limit. A wrong code
     * throws, but the claimed attempt must stay counted, hence noRollbackFor.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public OtpChallenge verify(String challengeToken, String code, OtpPurpose expected) {
        return verify(challengeToken, code, expected, null, null);
    }

    /** As above, but the challenge must belong to the given user and organization (for signed-in flows). */
    @Transactional(noRollbackFor = ApiException.class)
    public OtpChallenge verify(String challengeToken, String code, OtpPurpose expected, String userId,
            String organizationId) {
        OtpChallenge challenge = challenges.findByChallengeTokenHash(SessionTokens.sha256Hex(challengeToken))
                .orElseThrow(() -> ApiException.unauthorized(INVALID));
        if (userId != null && (!userId.equals(challenge.getUserId())
                || !organizationId.equals(challenge.getOrganizationId()))) {
            throw ApiException.unauthorized(INVALID);
        }
        if (challenge.getPurpose() != expected || challenge.getUsedAt() != null
                || !challenge.getExpiresAt().isAfter(Instant.now())
                || challenge.getAttempts() >= challenge.getMaxAttempts()) {
            throw ApiException.unauthorized(INVALID);
        }
        if (challenges.claimAttempt(challenge.getId()) != 1) {
            throw ApiException.unauthorized(INVALID);
        }
        byte[] expectedHash = challenge.getCodeHash().getBytes(java.nio.charset.StandardCharsets.UTF_8);
        byte[] submittedHash = codeHash(expected, challengeToken, code)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expectedHash, submittedHash)) {
            if (challenge.getAttempts() + 1 >= challenge.getMaxAttempts()) {
                audit.record(challenge.getOrganizationId(), challenge.getUserId(), "OTP_VERIFICATION_BLOCKED",
                        "OtpChallenge", challenge.getId(), Map.of("purpose", expected.name()));
            }
            throw ApiException.unauthorized(INVALID);
        }
        return challenge;
    }

    /** Finds a challenge that can still be resent: right purpose, unused and not expired. */
    @Transactional(readOnly = true)
    public java.util.Optional<OtpChallenge> find(String challengeToken, OtpPurpose purpose) {
        return challenges.findByChallengeTokenHash(SessionTokens.sha256Hex(challengeToken))
                .filter(c -> c.getPurpose() == purpose && c.getUsedAt() == null
                        && c.getExpiresAt().isAfter(Instant.now()));
    }

    /** Marks the challenge used; must run in the same transaction that creates the session. */
    public void consume(OtpChallenge challenge) {
        if (challenges.consume(challenge.getId(), Instant.now()) != 1) {
            throw ApiException.unauthorized(INVALID);
        }
    }

    private static String templateFor(OtpPurpose purpose) {
        return switch (purpose) {
            case EMAIL_VERIFICATION -> "EMAIL_VERIFICATION";
            case PASSWORD_RESET -> "PASSWORD_RESET_OTP";
            case LOGIN_VERIFICATION -> "LOGIN_VERIFICATION";
        };
    }

    private static String subjectFor(OtpPurpose purpose) {
        return switch (purpose) {
            case EMAIL_VERIFICATION -> "Verify your CitiSphere email";
            case PASSWORD_RESET -> "Your CitiSphere password reset code";
            case LOGIN_VERIFICATION -> "Your CitiSphere login verification code";
        };
    }

    static String codeHash(OtpPurpose purpose, String challengeToken, String code) {
        return SessionTokens.sha256Hex(purpose.name() + ":" + challengeToken + ":" + code);
    }
}
