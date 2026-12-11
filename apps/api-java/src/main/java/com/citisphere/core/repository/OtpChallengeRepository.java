package com.citisphere.core.repository;

import com.citisphere.core.domain.OtpChallenge;
import com.citisphere.core.domain.OtpPurpose;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface OtpChallengeRepository extends JpaRepository<OtpChallenge, String> {

    Optional<OtpChallenge> findByChallengeTokenHash(String challengeTokenHash);

    Optional<OtpChallenge> findFirstByOrganizationIdAndUserIdAndPurposeAndUsedAtIsNullOrderByLastSentAtDesc(
            String organizationId, String userId, OtpPurpose purpose);

    /** Failed attempts across recent challenges, so asking for a new code does not refresh the guess budget. */
    @Query("select coalesce(sum(c.attempts), 0) from OtpChallenge c where c.organizationId = :orgId "
            + "and c.userId = :userId and c.purpose = :purpose and c.createdAt > :since")
    long recentAttempts(@Param("orgId") String organizationId, @Param("userId") String userId,
            @Param("purpose") OtpPurpose purpose, @Param("since") Instant since);

    /** Retires open challenges; with a cutoff, challenges sent after it stay active (cooldown still running). */
    @Transactional
    @Modifying
    @Query("update OtpChallenge c set c.usedAt = :now where c.organizationId = :orgId and c.userId = :userId "
            + "and c.purpose = :purpose and c.usedAt is null and c.lastSentAt <= :sentBefore")
    int retireOpen(@Param("orgId") String organizationId, @Param("userId") String userId,
            @Param("purpose") OtpPurpose purpose, @Param("now") Instant now, @Param("sentBefore") Instant sentBefore);

    /** Claims one guess before the code is compared, so a parallel burst cannot exceed the limit. */
    @Transactional
    @Modifying
    @Query("update OtpChallenge c set c.attempts = c.attempts + 1 "
            + "where c.id = :id and c.usedAt is null and c.attempts < c.maxAttempts")
    int claimAttempt(@Param("id") String id);

    @Transactional
    @Modifying
    @Query("update OtpChallenge c set c.usedAt = :now where c.id = :id and c.usedAt is null and c.expiresAt > :now")
    int consume(@Param("id") String id, @Param("now") Instant now);

    @Transactional
    @Modifying
    @Query("update OtpChallenge c set c.usedAt = :now where c.userId = :userId and c.usedAt is null")
    int retireAllOpenForUser(@Param("userId") String userId, @Param("now") Instant now);
}
