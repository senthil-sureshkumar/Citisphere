package com.citisphere.core.emaildelivery;

import com.citisphere.core.common.Db;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.internet.MimeMessage;
import java.time.Instant;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Drains the email outbox: with EMAIL_DELIVERY_MODE=embedded the API claims pending rows with
 * SKIP LOCKED, sends them over SMTP, retries with exponential delay up to five attempts, and redacts the payload of
 * sensitive emails once they are sent or permanently failed.
 */
@Component
public class EmailDeliveryWorker {

    private static final Logger LOG = LoggerFactory.getLogger(EmailDeliveryWorker.class);

    private record Claimed(String id, String recipient, String subject, String template, JsonNode payload, int attempts) {
    }

    private final Db db;
    private final ObjectMapper mapper;
    private final TransactionTemplate tx;
    private final boolean enabled = "embedded".equals(System.getenv("EMAIL_DELIVERY_MODE"));
    private final AtomicBoolean draining = new AtomicBoolean(false);
    private JavaMailSenderImpl sender;

    public EmailDeliveryWorker(Db db, ObjectMapper mapper, PlatformTransactionManager manager) {
        this.db = db;
        this.mapper = mapper;
        this.tx = new TransactionTemplate(manager);
        if (enabled) LOG.info("Embedded durable email-outbox delivery enabled");
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return v == null || v.isEmpty() ? fallback : v;
    }

    private JavaMailSenderImpl sender() {
        if (sender != null) return sender;
        JavaMailSenderImpl s = new JavaMailSenderImpl();
        s.setHost(env("SMTP_HOST", "localhost"));
        s.setPort(Integer.parseInt(env("SMTP_PORT", "2525")));
        boolean secure = "true".equals(env("SMTP_SECURE", "false"));
        boolean productionLike = com.citisphere.core.common.Runtime.isProductionLike();
        boolean authenticated = !env("SMTP_USER", "").isEmpty();
        if (authenticated) {
            s.setUsername(env("SMTP_USER", ""));
            s.setPassword(env("SMTP_PASSWORD", ""));
        }
        Properties p = s.getJavaMailProperties();
        p.put("mail.smtp.auth", String.valueOf(authenticated));
        p.put("mail.smtp.ssl.enable", String.valueOf(secure));
        p.put("mail.smtp.starttls.enable", String.valueOf(!secure && (productionLike || authenticated)));
        p.put("mail.smtp.starttls.required", String.valueOf(!secure && productionLike));
        p.put("mail.smtp.connectiontimeout", "15000");
        p.put("mail.smtp.timeout", "20000");
        p.put("mail.smtp.writetimeout", "20000");
        this.sender = s;
        return s;
    }

    private Claimed claim() {
        return tx.execute(status -> {
            db.update("UPDATE \"EmailOutbox\" SET \"status\" = 'PENDING', \"lastError\" = 'Delivery interrupted; safely queued again', \"updatedAt\" = NOW() WHERE \"status\" = 'PROCESSING' AND \"updatedAt\" < NOW() - INTERVAL '10 minutes'", Db.params());
            var row = db.one("""
                    SELECT "id","recipient","subject","template","payload","attempts" FROM "EmailOutbox"
                    WHERE "status" = 'PENDING' AND "nextAttemptAt" <= NOW() ORDER BY "nextAttemptAt" ASC, "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT 1
                    """, Db.params());
            if (row.isEmpty()) return null;
            Map<String, Object> r = row.get();
            db.update("UPDATE \"EmailOutbox\" SET \"status\" = 'PROCESSING', \"attempts\" = \"attempts\" + 1, \"updatedAt\" = NOW() WHERE \"id\" = :id", Db.params("id", r.get("id")));
            return new Claimed((String) r.get("id"), (String) r.get("recipient"), (String) r.get("subject"), (String) r.get("template"),
                    r.get("payload") instanceof JsonNode n ? n : mapper.createObjectNode(), ((Number) r.get("attempts")).intValue());
        });
    }

    private String send(Claimed row) throws Exception {
        EmailRenderer.Rendered body = EmailRenderer.render(row.template(), row.payload());
        JavaMailSenderImpl s = sender();
        MimeMessage message = s.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(env("SMTP_FROM", "CitiSphere <no-reply@citisphere.local>"));
        helper.setTo(row.recipient());
        helper.setSubject(row.subject());
        helper.setText(body.text(), body.html());
        s.send(message);
        return message.getMessageID();
    }

    private boolean processOne() {
        Claimed row = claim();
        if (row == null) return false;
        boolean sensitive = EmailRenderer.SENSITIVE_TEMPLATES.contains(row.template());
        String providerId;
        try {
            providerId = send(row);
        } catch (Exception e) {
            String message = e.getMessage() == null ? "Unknown email delivery error" : e.getMessage();
            boolean failed = row.attempts() + 1 >= 5;
            long delayMinutes = Math.min(60, 1L << Math.min(row.attempts(), 5));
            db.update("""
                    UPDATE "EmailOutbox" SET "status" = CAST(:s AS "EmailStatus"), "lastError" = :err, "nextAttemptAt" = :next,
                    "payload" = CASE WHEN :redact THEN CAST('{"redacted":true}' AS jsonb) ELSE "payload" END, "updatedAt" = NOW()
                    WHERE "id" = :id AND "status" = 'PROCESSING' AND "attempts" = :attempts
                    """, Db.params("s", failed ? "FAILED" : "PENDING", "err", message.substring(0, Math.min(1000, message.length())),
                    "next", Instant.now().plusSeconds(delayMinutes * 60), "redact", failed && sensitive, "id", row.id(), "attempts", row.attempts() + 1));
            LOG.error("{\"event\":\"email.failed\",\"outboxId\":\"{}\",\"message\":\"{}\"}", row.id(), message.replace("\"", "'"));
            return true;
        }
        db.update("""
                UPDATE "EmailOutbox" SET "status" = 'SENT', "sentAt" = NOW(), "providerId" = :pid, "lastError" = NULL,
                "payload" = CASE WHEN :redact THEN CAST('{"redacted":true}' AS jsonb) ELSE "payload" END, "updatedAt" = NOW()
                WHERE "id" = :id AND "status" = 'PROCESSING' AND "attempts" = :attempts
                """, Db.params("pid", providerId, "redact", sensitive, "id", row.id(), "attempts", row.attempts() + 1));
        LOG.info("{\"event\":\"email.sent\",\"outboxId\":\"{}\",\"template\":\"{}\"}", row.id(), row.template());
        return true;
    }

    @Scheduled(fixedDelayString = "${EMAIL_DELIVERY_POLL_MS:5000}", initialDelay = 3000)
    public void drain() {
        if (!enabled || !draining.compareAndSet(false, true)) return;
        try {
            for (int i = 0; i < 20 && processOne(); i++) {
                // bounded batch keeps the API responsive
            }
        } catch (RuntimeException e) {
            LOG.error("Email outbox drain failed", e);
        } finally {
            draining.set(false);
        }
    }
}
