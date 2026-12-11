package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "EmployeeChange")
public class EmployeeChange extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "actorUserId", nullable = false)
    private String actorUserId;

    @Column(name = "changeType", nullable = false)
    private String changeType;

    @Column(name = "reason", nullable = false)
    private String reason;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "before", nullable = false)
    private JsonNode before;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "after", nullable = false)
    private JsonNode after;

    @Column(name = "effectiveAt", nullable = false)
    private Instant effectiveAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public EmployeeChange() {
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
    public String getActorUserId() { return actorUserId; }
    public void setActorUserId(String value) { this.actorUserId = value; }
    public String getChangeType() { return changeType; }
    public void setChangeType(String value) { this.changeType = value; }
    public String getReason() { return reason; }
    public void setReason(String value) { this.reason = value; }
    public JsonNode getBefore() { return before; }
    public void setBefore(JsonNode value) { this.before = value; }
    public JsonNode getAfter() { return after; }
    public void setAfter(JsonNode value) { this.after = value; }
    public Instant getEffectiveAt() { return effectiveAt; }
    public void setEffectiveAt(Instant value) { this.effectiveAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
