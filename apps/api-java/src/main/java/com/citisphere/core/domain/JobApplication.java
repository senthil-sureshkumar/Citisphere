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
@Table(name = "JobApplication")
public class JobApplication extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "jobOpeningId", nullable = false)
    private String jobOpeningId;

    @Column(name = "candidateId", nullable = false)
    private String candidateId;

    @Column(name = "employeeId", nullable = true)
    private String employeeId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "stage", nullable = false)
    private ApplicationStage stage = ApplicationStage.APPLIED;

    @Column(name = "note", nullable = true)
    private String note;

    @Column(name = "appliedAt", nullable = false)
    private Instant appliedAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    @Column(name = "convertedAt", nullable = true)
    private Instant convertedAt;

    public JobApplication() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (appliedAt == null) appliedAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getJobOpeningId() { return jobOpeningId; }
    public void setJobOpeningId(String value) { this.jobOpeningId = value; }
    public String getCandidateId() { return candidateId; }
    public void setCandidateId(String value) { this.candidateId = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public ApplicationStage getStage() { return stage; }
    public void setStage(ApplicationStage value) { this.stage = value; }
    public String getNote() { return note; }
    public void setNote(String value) { this.note = value; }
    public Instant getAppliedAt() { return appliedAt; }
    public void setAppliedAt(Instant value) { this.appliedAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
    public Instant getConvertedAt() { return convertedAt; }
    public void setConvertedAt(Instant value) { this.convertedAt = value; }
}
