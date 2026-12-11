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
@Table(name = "Subscription")
public class Subscription extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "plan", nullable = false)
    private PlanCode plan;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private SubscriptionStatus status = SubscriptionStatus.TRIALING;

    @Column(name = "employeeLimit", nullable = true)
    private Integer employeeLimit;

    @Column(name = "currentPeriodStart", nullable = false)
    private Instant currentPeriodStart;

    @Column(name = "currentPeriodEnd", nullable = false)
    private Instant currentPeriodEnd;

    @Column(name = "externalCustomerId", nullable = true)
    private String externalCustomerId;

    @Column(name = "externalSubscriptionId", nullable = true)
    private String externalSubscriptionId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public Subscription() {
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
    public PlanCode getPlan() { return plan; }
    public void setPlan(PlanCode value) { this.plan = value; }
    public SubscriptionStatus getStatus() { return status; }
    public void setStatus(SubscriptionStatus value) { this.status = value; }
    public Integer getEmployeeLimit() { return employeeLimit; }
    public void setEmployeeLimit(Integer value) { this.employeeLimit = value; }
    public Instant getCurrentPeriodStart() { return currentPeriodStart; }
    public void setCurrentPeriodStart(Instant value) { this.currentPeriodStart = value; }
    public Instant getCurrentPeriodEnd() { return currentPeriodEnd; }
    public void setCurrentPeriodEnd(Instant value) { this.currentPeriodEnd = value; }
    public String getExternalCustomerId() { return externalCustomerId; }
    public void setExternalCustomerId(String value) { this.externalCustomerId = value; }
    public String getExternalSubscriptionId() { return externalSubscriptionId; }
    public void setExternalSubscriptionId(String value) { this.externalSubscriptionId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
