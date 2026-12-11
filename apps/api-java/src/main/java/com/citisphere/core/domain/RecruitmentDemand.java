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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "RecruitmentDemand")
public class RecruitmentDemand extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "workforcePlanId", nullable = false)
    private String workforcePlanId;

    @Column(name = "requiredHeadcount", nullable = false)
    private int requiredHeadcount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "teamAllocation", nullable = true)
    private JsonNode teamAllocation;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private RecruitmentDemandStatus status = RecruitmentDemandStatus.OPEN;

    @Column(name = "createdByUserId", nullable = false)
    private String createdByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public RecruitmentDemand() {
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
    public String getWorkforcePlanId() { return workforcePlanId; }
    public void setWorkforcePlanId(String value) { this.workforcePlanId = value; }
    public int getRequiredHeadcount() { return requiredHeadcount; }
    public void setRequiredHeadcount(int value) { this.requiredHeadcount = value; }
    public JsonNode getTeamAllocation() { return teamAllocation; }
    public void setTeamAllocation(JsonNode value) { this.teamAllocation = value; }
    public RecruitmentDemandStatus getStatus() { return status; }
    public void setStatus(RecruitmentDemandStatus value) { this.status = value; }
    public String getCreatedByUserId() { return createdByUserId; }
    public void setCreatedByUserId(String value) { this.createdByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
