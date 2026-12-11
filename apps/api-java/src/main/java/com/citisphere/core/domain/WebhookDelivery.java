package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "WebhookDelivery")
public class WebhookDelivery extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "endpointId", nullable = false)
    private String endpointId;

    @Column(name = "event", nullable = false)
    private String event;

    @Column(name = "success", nullable = false)
    private boolean success;

    @Column(name = "responseStatus", nullable = true)
    private Integer responseStatus;

    @Column(name = "error", nullable = true)
    private String error;

    @Column(name = "durationMs", nullable = false)
    private int durationMs;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public WebhookDelivery() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getEndpointId() { return endpointId; }
    public void setEndpointId(String value) { this.endpointId = value; }
    public String getEvent() { return event; }
    public void setEvent(String value) { this.event = value; }
    public boolean isSuccess() { return success; }
    public void setSuccess(boolean value) { this.success = value; }
    public Integer getResponseStatus() { return responseStatus; }
    public void setResponseStatus(Integer value) { this.responseStatus = value; }
    public String getError() { return error; }
    public void setError(String value) { this.error = value; }
    public int getDurationMs() { return durationMs; }
    public void setDurationMs(int value) { this.durationMs = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
