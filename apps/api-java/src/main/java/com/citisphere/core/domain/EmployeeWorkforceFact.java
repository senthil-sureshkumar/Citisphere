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
@Table(name = "EmployeeWorkforceFact")
public class EmployeeWorkforceFact extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "eventType", nullable = false)
    private WorkforceHistoryEventType eventType;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = true)
    private EmployeeStatus status;

    @Column(name = "active", nullable = true)
    private Boolean active;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "departmentName", nullable = true)
    private String departmentName;

    @Column(name = "teamId", nullable = true)
    private String teamId;

    @Column(name = "teamName", nullable = true)
    private String teamName;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "previousStatus", nullable = true)
    private EmployeeStatus previousStatus;

    @Column(name = "previousDepartmentId", nullable = true)
    private String previousDepartmentId;

    @Column(name = "previousDepartmentName", nullable = true)
    private String previousDepartmentName;

    @Column(name = "previousTeamId", nullable = true)
    private String previousTeamId;

    @Column(name = "previousTeamName", nullable = true)
    private String previousTeamName;

    @Column(name = "effectiveAt", nullable = false)
    private Instant effectiveAt;

    @Column(name = "source", nullable = false)
    private String source;

    @Column(name = "sourceKey", nullable = false)
    private String sourceKey;

    @Column(name = "recordedByUserId", nullable = true)
    private String recordedByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public EmployeeWorkforceFact() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public WorkforceHistoryEventType getEventType() { return eventType; }
    public void setEventType(WorkforceHistoryEventType value) { this.eventType = value; }
    public EmployeeStatus getStatus() { return status; }
    public void setStatus(EmployeeStatus value) { this.status = value; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean value) { this.active = value; }
    public String getDepartmentId() { return departmentId; }
    public void setDepartmentId(String value) { this.departmentId = value; }
    public String getDepartmentName() { return departmentName; }
    public void setDepartmentName(String value) { this.departmentName = value; }
    public String getTeamId() { return teamId; }
    public void setTeamId(String value) { this.teamId = value; }
    public String getTeamName() { return teamName; }
    public void setTeamName(String value) { this.teamName = value; }
    public EmployeeStatus getPreviousStatus() { return previousStatus; }
    public void setPreviousStatus(EmployeeStatus value) { this.previousStatus = value; }
    public String getPreviousDepartmentId() { return previousDepartmentId; }
    public void setPreviousDepartmentId(String value) { this.previousDepartmentId = value; }
    public String getPreviousDepartmentName() { return previousDepartmentName; }
    public void setPreviousDepartmentName(String value) { this.previousDepartmentName = value; }
    public String getPreviousTeamId() { return previousTeamId; }
    public void setPreviousTeamId(String value) { this.previousTeamId = value; }
    public String getPreviousTeamName() { return previousTeamName; }
    public void setPreviousTeamName(String value) { this.previousTeamName = value; }
    public Instant getEffectiveAt() { return effectiveAt; }
    public void setEffectiveAt(Instant value) { this.effectiveAt = value; }
    public String getSource() { return source; }
    public void setSource(String value) { this.source = value; }
    public String getSourceKey() { return sourceKey; }
    public void setSourceKey(String value) { this.sourceKey = value; }
    public String getRecordedByUserId() { return recordedByUserId; }
    public void setRecordedByUserId(String value) { this.recordedByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
