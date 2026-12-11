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
@Table(name = "AccessRequest")
public class AccessRequest {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "fullName", nullable = false)
    private String fullName;

    @Column(name = "workEmail", nullable = false)
    private String workEmail;

    @Column(name = "companyName", nullable = false)
    private String companyName;

    @Column(name = "companySize", nullable = false)
    private String companySize;

    @Column(name = "planInterest", nullable = true)
    private String planInterest;

    @Column(name = "message", nullable = true)
    private String message;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private AccessRequestStatus status = AccessRequestStatus.NEW;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public AccessRequest() {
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
    public String getFullName() { return fullName; }
    public void setFullName(String value) { this.fullName = value; }
    public String getWorkEmail() { return workEmail; }
    public void setWorkEmail(String value) { this.workEmail = value; }
    public String getCompanyName() { return companyName; }
    public void setCompanyName(String value) { this.companyName = value; }
    public String getCompanySize() { return companySize; }
    public void setCompanySize(String value) { this.companySize = value; }
    public String getPlanInterest() { return planInterest; }
    public void setPlanInterest(String value) { this.planInterest = value; }
    public String getMessage() { return message; }
    public void setMessage(String value) { this.message = value; }
    public AccessRequestStatus getStatus() { return status; }
    public void setStatus(AccessRequestStatus value) { this.status = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
