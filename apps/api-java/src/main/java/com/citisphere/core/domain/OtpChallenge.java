package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "MfaChallenge")
public class OtpChallenge extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "userId", nullable = false)
    private String userId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "purpose", nullable = false)
    private OtpPurpose purpose = OtpPurpose.LOGIN_VERIFICATION;

    @Column(name = "challengeTokenHash", nullable = false)
    private String challengeTokenHash;

    @Column(name = "codeHash", nullable = false)
    private String codeHash;

    @Column(name = "expiresAt", nullable = false)
    private Instant expiresAt;

    @Column(name = "usedAt", nullable = true)
    private Instant usedAt;

    @Column(name = "attempts", nullable = false)
    private int attempts = 0;

    @Column(name = "maxAttempts", nullable = false)
    private int maxAttempts = 5;

    @Column(name = "lastSentAt", nullable = false)
    private Instant lastSentAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public OtpChallenge() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (lastSentAt == null) lastSentAt = now;
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getUserId() { return userId; }
    public void setUserId(String value) { this.userId = value; }
    public OtpPurpose getPurpose() { return purpose; }
    public void setPurpose(OtpPurpose value) { this.purpose = value; }
    public String getChallengeTokenHash() { return challengeTokenHash; }
    public void setChallengeTokenHash(String value) { this.challengeTokenHash = value; }
    public String getCodeHash() { return codeHash; }
    public void setCodeHash(String value) { this.codeHash = value; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant value) { this.expiresAt = value; }
    public Instant getUsedAt() { return usedAt; }
    public void setUsedAt(Instant value) { this.usedAt = value; }
    public int getAttempts() { return attempts; }
    public void setAttempts(int value) { this.attempts = value; }
    public int getMaxAttempts() { return maxAttempts; }
    public void setMaxAttempts(int value) { this.maxAttempts = value; }
    public Instant getLastSentAt() { return lastSentAt; }
    public void setLastSentAt(Instant value) { this.lastSentAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
