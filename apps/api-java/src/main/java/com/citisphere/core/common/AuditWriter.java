package com.citisphere.core.common;

import com.citisphere.core.domain.AuditLog;
import com.citisphere.core.repository.AuditLogRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Writes audit rows inside the caller's transaction. */
@Component
public class AuditWriter {

    private final AuditLogRepository auditLogs;
    private final ObjectMapper mapper;

    public AuditWriter(AuditLogRepository auditLogs, ObjectMapper mapper) {
        this.auditLogs = auditLogs;
        this.mapper = mapper;
    }

    public void record(String organizationId, String actorUserId, String action, String resourceType,
            String resourceId, Map<String, ?> metadata) {
        AuditLog entry = new AuditLog();
        entry.setOrganizationId(organizationId);
        entry.setActorUserId(actorUserId);
        entry.setAction(action);
        entry.setResourceType(resourceType);
        entry.setResourceId(resourceId);
        if (metadata != null) {
            JsonNode json = mapper.valueToTree(metadata);
            entry.setMetadata(json);
        }
        auditLogs.save(entry);
    }

    public void recordWithReason(String organizationId, String actorUserId, String action, String resourceType,
            String resourceId, String reason, Map<String, ?> metadata) {
        AuditLog entry = new AuditLog();
        entry.setOrganizationId(organizationId);
        entry.setActorUserId(actorUserId);
        entry.setAction(action);
        entry.setResourceType(resourceType);
        entry.setResourceId(resourceId);
        entry.setReason(reason);
        if (metadata != null) entry.setMetadata(mapper.valueToTree(metadata));
        auditLogs.save(entry);
    }
}
