package com.citisphere.core.webhooks;

import java.util.Map;

/** Fire-and-forget outbound events. The real implementation is WebhookService. */
public interface WebhookEmitter {

    void emit(String organizationId, String event, Map<String, Object> payload);
}
