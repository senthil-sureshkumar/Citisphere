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
@Table(name = "User")
public class User extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "email", nullable = false)
    private String email;

    @Column(name = "passwordHash", nullable = true)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private UserStatus status = UserStatus.INVITED;

    @Column(name = "failedLoginAttempts", nullable = false)
    private int failedLoginAttempts = 0;

    @Column(name = "lockedUntil", nullable = true)
    private Instant lockedUntil;

    @Column(name = "mfaEnabled", nullable = false)
    private boolean mfaEnabled = false;

    @Column(name = "emailVerifiedAt", nullable = true)
    private Instant emailVerifiedAt;

    @Column(name = "lastLoginAt", nullable = true)
    private Instant lastLoginAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public User() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getEmail() { return email; }
    public void setEmail(String value) { this.email = value; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String value) { this.passwordHash = value; }
    public UserStatus getStatus() { return status; }
    public void setStatus(UserStatus value) { this.status = value; }
    public int getFailedLoginAttempts() { return failedLoginAttempts; }
    public void setFailedLoginAttempts(int value) { this.failedLoginAttempts = value; }
    public Instant getLockedUntil() { return lockedUntil; }
    public void setLockedUntil(Instant value) { this.lockedUntil = value; }
    public boolean isMfaEnabled() { return mfaEnabled; }
    public void setMfaEnabled(boolean value) { this.mfaEnabled = value; }
    public Instant getEmailVerifiedAt() { return emailVerifiedAt; }
    public void setEmailVerifiedAt(Instant value) { this.emailVerifiedAt = value; }
    public Instant getLastLoginAt() { return lastLoginAt; }
    public void setLastLoginAt(Instant value) { this.lastLoginAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
