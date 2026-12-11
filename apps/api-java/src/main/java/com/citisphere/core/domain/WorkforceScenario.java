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
@Table(name = "WorkforceScenario")
public class WorkforceScenario extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "groupId", nullable = false)
    private String groupId;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "description", nullable = true)
    private String description;

    @Column(name = "baselineFrom", nullable = false)
    private LocalDate baselineFrom;

    @Column(name = "baselineTo", nullable = false)
    private LocalDate baselineTo;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "assumptions", nullable = false)
    private JsonNode assumptions;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "baselineSnapshot", nullable = false)
    private JsonNode baselineSnapshot;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "result", nullable = false)
    private JsonNode result;

    @Column(name = "version", nullable = false)
    private int version = 1;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private WorkforceScenarioStatus status = WorkforceScenarioStatus.DRAFT;

    @Column(name = "isLatest", nullable = false)
    private boolean isLatest = true;

    @Column(name = "createdByUserId", nullable = false)
    private String createdByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public WorkforceScenario() {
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
    public String getGroupId() { return groupId; }
    public void setGroupId(String value) { this.groupId = value; }
    public String getName() { return name; }
    public void setName(String value) { this.name = value; }
    public String getDescription() { return description; }
    public void setDescription(String value) { this.description = value; }
    public LocalDate getBaselineFrom() { return baselineFrom; }
    public void setBaselineFrom(LocalDate value) { this.baselineFrom = value; }
    public LocalDate getBaselineTo() { return baselineTo; }
    public void setBaselineTo(LocalDate value) { this.baselineTo = value; }
    public JsonNode getAssumptions() { return assumptions; }
    public void setAssumptions(JsonNode value) { this.assumptions = value; }
    public JsonNode getBaselineSnapshot() { return baselineSnapshot; }
    public void setBaselineSnapshot(JsonNode value) { this.baselineSnapshot = value; }
    public JsonNode getResult() { return result; }
    public void setResult(JsonNode value) { this.result = value; }
    public int getVersion() { return version; }
    public void setVersion(int value) { this.version = value; }
    public WorkforceScenarioStatus getStatus() { return status; }
    public void setStatus(WorkforceScenarioStatus value) { this.status = value; }
    public boolean isIsLatest() { return isLatest; }
    public void setIsLatest(boolean value) { this.isLatest = value; }
    public String getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(String value) { this.createdByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
