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
@Table(name = "BenefitEnrollment")
public class BenefitEnrollment extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "planId", nullable = false)
    private String planId;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private BenefitEnrollmentStatus status = BenefitEnrollmentStatus.ACTIVE;

    @Column(name = "enrolledAt", nullable = false)
    private Instant enrolledAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public BenefitEnrollment() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (enrolledAt == null) enrolledAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getPlanId() { return planId; }
    public void setPlanId(String value) { this.planId = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public BenefitEnrollmentStatus getStatus() { return status; }
    public void setStatus(BenefitEnrollmentStatus value) { this.status = value; }
    public Instant getEnrolledAt() { return enrolledAt; }
    public void setEnrolledAt(Instant value) { this.enrolledAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
