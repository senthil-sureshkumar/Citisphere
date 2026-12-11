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
import java.time.LocalDate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "PayrollRun")
public class PayrollRun extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "periodStart", nullable = false)
    private LocalDate periodStart;

    @Column(name = "periodEnd", nullable = false)
    private LocalDate periodEnd;

    @Column(name = "payDate", nullable = false)
    private LocalDate payDate;

    @Column(name = "currency", nullable = false)
    private String currency = "INR";

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private PayrollRunStatus status = PayrollRunStatus.DRAFT;

    @Column(name = "createdByUserId", nullable = false)
    private String createdByUserId;

    @Column(name = "approvedByUserId", nullable = true)
    private String approvedByUserId;

    @Column(name = "approvedAt", nullable = true)
    private Instant approvedAt;

    @Column(name = "paidAt", nullable = true)
    private Instant paidAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public PayrollRun() {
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
    public LocalDate getPeriodStart() { return periodStart; }
    public void setPeriodStart(LocalDate value) { this.periodStart = value; }
    public LocalDate getPeriodEnd() { return periodEnd; }
    public void setPeriodEnd(LocalDate value) { this.periodEnd = value; }
    public LocalDate getPayDate() { return payDate; }
    public void setPayDate(LocalDate value) { this.payDate = value; }
    public String getCurrency() { return currency; }
    public void setCurrency(String value) { this.currency = value; }
    public PayrollRunStatus getStatus() { return status; }
    public void setStatus(PayrollRunStatus value) { this.status = value; }
    public String getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(String value) { this.createdByUserId = value; }
    public String getApprovedByUserId() { return approvedByUserId; }
    public void setApprovedByUserId(String value) { this.approvedByUserId = value; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant value) { this.approvedAt = value; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant value) { this.paidAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
