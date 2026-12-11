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
@Table(name = "PerformanceGoal")
public class PerformanceGoal extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "description", nullable = false)
    private String description;

    @Column(name = "successCriteria", nullable = true)
    private String successCriteria;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "source", nullable = false)
    private GoalSource source = GoalSource.ASSIGNED;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private GoalStatus status = GoalStatus.NOT_STARTED;

    @Column(name = "progress", nullable = false)
    private int progress = 0;

    @Column(name = "targetDate", nullable = false)
    private LocalDate targetDate;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public PerformanceGoal() {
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
    public String getTitle() { return title; }
    public void setTitle(String value) { this.title = value; }
    public String getDescription() { return description; }
    public void setDescription(String value) { this.description = value; }
    public String getSuccessCriteria() { return successCriteria; }
    public void setSuccessCriteria(String value) { this.successCriteria = value; }
    public GoalSource getSource() { return source; }
    public void setSource(GoalSource value) { this.source = value; }
    public GoalStatus getStatus() { return status; }
    public void setStatus(GoalStatus value) { this.status = value; }
    public int getProgress() { return progress; }
    public void setProgress(int value) { this.progress = value; }
    public LocalDate getTargetDate() { return targetDate; }
    public void setTargetDate(LocalDate value) { this.targetDate = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
