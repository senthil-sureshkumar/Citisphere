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
@Table(name = "PolicyAcknowledgement")
public class PolicyAcknowledgement extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "policyId", nullable = false)
    private String policyId;

    @Column(name = "userId", nullable = false)
    private String userId;

    @Column(name = "acknowledgedAt", nullable = false)
    private Instant acknowledgedAt;

    public PolicyAcknowledgement() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (acknowledgedAt == null) acknowledgedAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getPolicyId() { return policyId; }
    public void setPolicyId(String value) { this.policyId = value; }
    public String getUserId() { return userId; }
    public void setUserId(String value) { this.userId = value; }
    public Instant getAcknowledgedAt() { return acknowledgedAt; }
    public void setAcknowledgedAt(Instant value) { this.acknowledgedAt = value; }
}
