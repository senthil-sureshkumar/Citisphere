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
@Table(name = "WorkforceInsight")
public class WorkforceInsight extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "teamId", nullable = true)
    private String teamId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "type", nullable = false)
    private WorkforceInsightType type;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "severity", nullable = false)
    private WorkforceInsightSeverity severity;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private WorkforceInsightStatus status = WorkforceInsightStatus.OPEN;

    @Column(name = "explanation", nullable = false)
    private String explanation;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "evidence", nullable = false)
    private JsonNode evidence;

    @Column(name = "fingerprint", nullable = false)
    private String fingerprint;

    @Column(name = "detectedAt", nullable = false)
    private Instant detectedAt;

    @Column(name = "resolvedAt", nullable = true)
    private Instant resolvedAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public WorkforceInsight() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (detectedAt == null) detectedAt = now;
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
    public String getTeamId() { return teamId; }
    public void setTeamId(String value) { this.teamId = value; }
    public WorkforceInsightType getType() { return type; }
    public void setType(WorkforceInsightType value) { this.type = value; }
    public WorkforceInsightSeverity getSeverity() { return severity; }
    public void setSeverity(WorkforceInsightSeverity value) { this.severity = value; }
    public WorkforceInsightStatus getStatus() { return status; }
    public void setStatus(WorkforceInsightStatus value) { this.status = value; }
    public String getExplanation() { return explanation; }
    public void setExplanation(String value) { this.explanation = value; }
    public JsonNode getEvidence() { return evidence; }
    public void setEvidence(JsonNode value) { this.evidence = value; }
    public String getFingerprint() { return fingerprint; }
    public void setFingerprint(String value) { this.fingerprint = value; }
    public Instant getDetectedAt() { return detectedAt; }
    public void setDetectedAt(Instant value) { this.detectedAt = value; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant value) { this.resolvedAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
