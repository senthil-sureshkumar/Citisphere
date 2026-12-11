package com.citisphere.core.repository;

import com.citisphere.core.domain.Invitation;
import com.citisphere.core.domain.InvitationStatus;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface InvitationRepository extends JpaRepository<Invitation, String> {

    Optional<Invitation> findByTokenHash(String tokenHash);

    /** Accepts a pending, unexpired invitation; returns 0 if someone else got there first. */
    @Transactional
    @Modifying
    @Query("update Invitation i set i.status = :accepted, i.acceptedAt = :now "
            + "where i.id = :id and i.status = :pending and i.expiresAt > :now")
    int accept(@Param("id") String id, @Param("now") Instant now, @Param("accepted") InvitationStatus accepted,
            @Param("pending") InvitationStatus pending);

    java.util.Optional<com.citisphere.core.domain.Invitation> findByIdAndOrganizationId(String id, String organizationId);
}
