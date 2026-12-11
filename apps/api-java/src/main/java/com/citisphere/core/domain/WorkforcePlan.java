package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import com.fasterxml.jackson.databind.JsonNode;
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
@Table(name = "WorkforcePlan")
public class WorkforcePlan extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "selectedScenarioId", nullable = true)
    private String selectedScenarioId;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "description", nullable = true)
    private String description;

    @Column(name = "planningPeriodStart", nullable = false)
    private LocalDate planningPeriodStart;

    @Column(name = "planningPeriodEnd", nullable = false)
    private LocalDate planningPeriodEnd;

    @Column(name = "baselineDate", nullable = false)
    private LocalDate baselineDate;

    @Column(name = "currentHeadcount", nullable = false)
    private int currentHeadcount;

    @Column(name = "targetHeadcount", nullable = false)
    private int targetHeadcount;

    @Column(name = "requiredChange", nullable = false)
    private int requiredChange;

    @Column(name = "workforceGap", nullable = false)
    private int workforceGap;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "baselineSnapshot", nullable = false)
    private JsonNode baselineSnapshot;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "departmentAllocation", nullable = true)
    private JsonNode departmentAllocation;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "teamAllocation", nullable = true)
    private JsonNode teamAllocation;

    @Column(name = "ownerUserId", nullable = false)
    private String ownerUserId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private WorkforcePlanStatus status = WorkforcePlanStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "approvalState", nullable = false)
    private WorkforcePlanApprovalState approvalState = WorkforcePlanApprovalState.NOT_SUBMITTED;

    @Column(name = "decisionByUserId", nullable = true)
    private String decisionByUserId;

    @Column(name = "decisionAt", nullable = true)
    private Instant decisionAt;

    @Column(name = "decisionReason", nullable = true)
    private String decisionReason;

    @Column(name = "createdByUserId", nullable = false)
    private String createdByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public WorkforcePlan() {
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
    public String getDepartmentId() { return departmentId; }
    public void setDepartmentId(String value) { this.departmentId = value; }
    public String getSelectedScenarioId() { return selectedScenarioId; }
    public void setSelectedScenarioId(String value) { this.selectedScenarioId = value; }
    public String getName() { return name; }
    public void setName(String value) { this.name = value; }
    public String getDescription() { return description; }
    public void setDescription(String value) { this.description = value; }
    public LocalDate getPlanningPeriodStart() { return planningPeriodStart; }
    public void setPlanningPeriodStart(LocalDate value) { this.planningPeriodStart = value; }
    public LocalDate getPlanningPeriodEnd() { return planningPeriodEnd; }
    public void setPlanningPeriodEnd(LocalDate value) { this.planningPeriodEnd = value; }
    public LocalDate getBaselineDate() { return baselineDate; }
    public void setBaselineDate(LocalDate value) { this.baselineDate = value; }
    public int getCurrentHeadcount() { return currentHeadcount; }
    public void setCurrentHeadcount(int value) { this.currentHeadcount = value; }
    public int getTargetHeadcount() { return targetHeadcount; }
    public void setTargetHeadcount(int value) { this.targetHeadcount = value; }
    public int getRequiredChange() { return requiredChange; }
    public void setRequiredChange(int value) { this.requiredChange = value; }
    public int getWorkforceGap() { return workforceGap; }
    public void setWorkforceGap(int value) { this.workforceGap = value; }
    public JsonNode getBaselineSnapshot() { return baselineSnapshot; }
    public void setBaselineSnapshot(JsonNode value) { this.baselineSnapshot = value; }
    public JsonNode getDepartmentAllocation() { return departmentAllocation; }
    public void setDepartmentAllocation(JsonNode value) { this.departmentAllocation = value; }
    public JsonNode getTeamAllocation() { return teamAllocation; }
    public void setTeamAllocation(JsonNode value) { this.teamAllocation = value; }
    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String value) { this.ownerUserId = value; }
    public WorkforcePlanStatus getStatus() { return status; }
    public void setStatus(WorkforcePlanStatus value) { this.status = value; }
    public WorkforcePlanApprovalState getApprovalState() { return approvalState; }
    public void setApprovalState(WorkforcePlanApprovalState value) { this.approvalState = value; }
    public String getDecisionByUserId() { return decisionByUserId; }
    public void setDecisionByUserId(String value) { this.decisionByUserId = value; }
    public Instant getDecisionAt() { return decisionAt; }
    public void setDecisionAt(Instant value) { this.decisionAt = value; }
    public String getDecisionReason() { return decisionReason; }
    public void setDecisionReason(String value) { this.decisionReason = value; }
    public String getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(String value) { this.createdByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
