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
@Table(name = "EngagementPulse")
public class EngagementPulse extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "question", nullable = false)
    private String question;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private EngagementPulseStatus status = EngagementPulseStatus.DRAFT;

    @Column(name = "minimumResponses", nullable = false)
    private int minimumResponses = 3;

    @Column(name = "opensAt", nullable = false)
    private Instant opensAt;

    @Column(name = "closesAt", nullable = false)
    private Instant closesAt;

    @Column(name = "createdByUserId", nullable = false)
    private String createdByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public EngagementPulse() {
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
    public String getTitle() { return title; }
    public void setTitle(String value) { this.title = value; }
    public String getQuestion() { return question; }
    public void setQuestion(String value) { this.question = value; }
    public EngagementPulseStatus getStatus() { return status; }
    public void setStatus(EngagementPulseStatus value) { this.status = value; }
    public int getMinimumResponses() { return minimumResponses; }
    public void setMinimumResponses(int value) { this.minimumResponses = value; }
    public Instant getOpensAt() { return opensAt; }
    public void setOpensAt(Instant value) { this.opensAt = value; }
    public Instant getClosesAt() { return closesAt; }
    public void setClosesAt(Instant value) { this.closesAt = value; }
    public String getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(String value) { this.createdByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
