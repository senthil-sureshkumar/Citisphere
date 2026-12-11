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
import java.math.BigDecimal;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "LeaveRequest")
public class LeaveRequest extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "policyId", nullable = false)
    private String policyId;

    @Column(name = "startDate", nullable = false)
    private Instant startDate;

    @Column(name = "endDate", nullable = false)
    private Instant endDate;

    @Column(name = "days", nullable = false)
    private BigDecimal days;

    @Column(name = "reason", nullable = false)
    private String reason;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private LeaveRequestStatus status = LeaveRequestStatus.PENDING;

    @Column(name = "reviewerUserId", nullable = true)
    private String reviewerUserId;

    @Column(name = "decisionNote", nullable = true)
    private String decisionNote;

    @Column(name = "decidedAt", nullable = true)
    private Instant decidedAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public LeaveRequest() {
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
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public String getPolicyId() { return policyId; }
    public void setPolicyId(String value) { this.policyId = value; }
    public Instant getStartDate() { return startDate; }
    public void setStartDate(Instant value) { this.startDate = value; }
    public Instant getEndDate() { return endDate; }
    public void setEndDate(Instant value) { this.endDate = value; }
    public BigDecimal getDays() { return days; }
    public void setDays(BigDecimal value) { this.days = value; }
    public String getReason() { return reason; }
    public void setReason(String value) { this.reason = value; }
    public LeaveRequestStatus getStatus() { return status; }
    public void setStatus(LeaveRequestStatus value) { this.status = value; }
    public String getReviewerUserId() { return reviewerUserId; }
    public void setReviewerUserId(String value) { this.reviewerUserId = value; }
    public String getDecisionNote() { return decisionNote; }
    public void setDecisionNote(String value) { this.decisionNote = value; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant value) { this.decidedAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
