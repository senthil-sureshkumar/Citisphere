package com.citisphere.core.repository;

import com.citisphere.core.domain.Session;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface SessionRepository extends JpaRepository<Session, String> {

    Optional<Session> findByTokenHash(String tokenHash);

    List<Session> findByUserIdAndExpiresAtAfterOrderByLastSeenAtDesc(String userId, Instant now);

    @Transactional
    @Modifying
    @Query("delete from Session s where s.id = :id and s.userId = :userId")
    int deleteByIdAndUserId(@Param("id") String id, @Param("userId") String userId);

    @Transactional
    @Modifying
    @Query("update Session s set s.lastSeenAt = :now where s.id = :id")
    int touch(@Param("id") String id, @Param("now") Instant now);

    @Transactional
    @Modifying
    @Query("delete from Session s where s.userId = :userId")
    int deleteAllForUser(@Param("userId") String userId);

    @Transactional
    @Modifying
    @Query("delete from Session s where s.userId = :userId and s.id <> :keepId")
    int deleteOthersForUser(@Param("userId") String userId, @Param("keepId") String keepId);
}
