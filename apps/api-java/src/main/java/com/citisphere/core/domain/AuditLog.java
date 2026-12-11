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
@Table(name = "AuditLog")
public class AuditLog extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "actorUserId", nullable = true)
    private String actorUserId;

    @Column(name = "action", nullable = false)
    private String action;

    @Column(name = "resourceType", nullable = false)
    private String resourceType;

    @Column(name = "resourceId", nullable = true)
    private String resourceId;

    @Column(name = "reason", nullable = true)
    private String reason;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metadata", nullable = true)
    private JsonNode metadata;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public AuditLog() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getActorUserId() { return actorUserId; }
    public void setActorUserId(String value) { this.actorUserId = value; }
    public String getAction() { return action; }
    public void setAction(String value) { this.action = value; }
    public String getResourceType() { return resourceType; }
    public void setResourceType(String value) { this.resourceType = value; }
    public String getResourceId() { return resourceId; }
    public void setResourceId(String value) { this.resourceId = value; }
    public String getReason() { return reason; }
    public void setReason(String value) { this.reason = value; }
    public JsonNode getMetadata() { return metadata; }
    public void setMetadata(JsonNode value) { this.metadata = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
