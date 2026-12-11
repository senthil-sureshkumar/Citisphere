package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "EngagementResponse")
public class EngagementResponse extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "pulseId", nullable = false)
    private String pulseId;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "respondentHash", nullable = false)
    private String respondentHash;

    @Column(name = "score", nullable = false)
    private int score;

    @Column(name = "comment", nullable = true)
    private String comment;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public EngagementResponse() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getPulseId() { return pulseId; }
    public void setPulseId(String value) { this.pulseId = value; }
    public String getDepartmentId() { return departmentId; }
    public void setDepartmentId(String value) { this.departmentId = value; }
    public String getRespondentHash() { return respondentHash; }
    public void setRespondentHash(String value) { this.respondentHash = value; }
    public int getScore() { return score; }
    public void setScore(int value) { this.score = value; }
    public String getComment() { return comment; }
    public void setComment(String value) { this.comment = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
