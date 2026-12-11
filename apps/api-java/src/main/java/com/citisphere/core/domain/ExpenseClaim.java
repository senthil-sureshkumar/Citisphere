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
import java.time.LocalDate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "ExpenseClaim")
public class ExpenseClaim extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "category", nullable = false)
    private String category;

    @Column(name = "amount", nullable = false)
    private BigDecimal amount;

    @Column(name = "currency", nullable = false)
    private String currency = "INR";

    @Column(name = "incurredOn", nullable = false)
    private LocalDate incurredOn;

    @Column(name = "description", nullable = false)
    private String description;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private ExpenseStatus status = ExpenseStatus.SUBMITTED;

    @Column(name = "reviewerUserId", nullable = true)
    private String reviewerUserId;

    @Column(name = "decisionNote", nullable = true)
    private String decisionNote;

    @Column(name = "decidedAt", nullable = true)
    private Instant decidedAt;

    @Column(name = "paidAt", nullable = true)
    private Instant paidAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public ExpenseClaim() {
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
    public String getCategory() { return category; }
    public void setCategory(String value) { this.category = value; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal value) { this.amount = value; }
    public String getCurrency() { return currency; }
    public void setCurrency(String value) { this.currency = value; }
    public LocalDate getIncurredOn() { return incurredOn; }
    public void setIncurredOn(LocalDate value) { this.incurredOn = value; }
    public String getDescription() { return description; }
    public void setDescription(String value) { this.description = value; }
    public ExpenseStatus getStatus() { return status; }
    public void setStatus(ExpenseStatus value) { this.status = value; }
    public String getReviewerUserId() { return reviewerUserId; }
    public void setReviewerUserId(String value) { this.reviewerUserId = value; }
    public String getDecisionNote() { return decisionNote; }
    public void setDecisionNote(String value) { this.decisionNote = value; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant value) { this.decidedAt = value; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant value) { this.paidAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
