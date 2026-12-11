package com.citisphere.core.common;

import com.citisphere.core.domain.EmailOutbox;
import com.citisphere.core.repository.EmailOutboxRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Queues an email row; delivery is done by the email-operations worker. */
@Component
public class Outbox {

    private final EmailOutboxRepository outbox;
    private final ObjectMapper mapper;

    public Outbox(EmailOutboxRepository outbox, ObjectMapper mapper) {
        this.outbox = outbox;
        this.mapper = mapper;
    }

    public EmailOutbox enqueue(String organizationId, String recipient, String template, String subject,
            Map<String, Object> payload) {
        EmailOutbox row = new EmailOutbox();
        row.setOrganizationId(organizationId);
        row.setRecipient(recipient);
        row.setTemplate(template);
        row.setSubject(subject);
        row.setPayload(mapper.valueToTree(payload));
        return outbox.save(row);
    }
}
