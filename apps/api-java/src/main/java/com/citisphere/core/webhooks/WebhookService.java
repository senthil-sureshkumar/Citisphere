package com.citisphere.core.webhooks;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.citisphere.core.security.SessionTokens;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Webhook endpoints and the real WebhookEmitter: signed, fire-and-forget delivery that refuses private addresses. */
@Service
public class WebhookService implements WebhookEmitter {


    private static final Logger log = LoggerFactory.getLogger(WebhookService.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final Db db;
    private final AuditWriter audit;
    private final ObjectMapper mapper;
    private final HttpClient client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).connectTimeout(TIMEOUT).build();


    private final ExecutorService executor = Executors.newFixedThreadPool(4, r -> {
        Thread t = new Thread(r, "webhook-dispatch");
        t.setDaemon(true);
        return t;
    });

    public WebhookService(Db db, AuditWriter audit, ObjectMapper mapper) {
        this.db = db;
        this.audit = audit;
        this.mapper = mapper;
    }

    private static boolean allowLocal() {
        return "true".equals(System.getenv("WEBHOOKS_ALLOW_LOCAL")) && !"production".equals(System.getenv("NODE_ENV"))
                && !"production".equals(System.getenv("APP_ENV"));
    }

    private static AuthContext hr() {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, RoleCode.HR);
        Access.requireOrganizationHr(auth);
        return auth;
    }

    private static List<String> events(Body in, String key, boolean required) {
        JsonNode node = in.raw(key);
        if (node == null || node.isNull()) {
            if (required) throw ApiException.badRequest("events must be an array");
            return null;
        }
        if (!node.isArray() || node.size() < 1 || node.size() > 10) throw ApiException.badRequest("events must contain between 1 and 10 items");
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (JsonNode e : node) {
            if (!e.isTextual() || !WebhookSigning.EVENTS.contains(e.asText())) {
                throw ApiException.badRequest("each value in events must be one of the following values: " + String.join(", ", WebhookSigning.EVENTS));
            }
            out.add(e.asText());
        }
        return new ArrayList<>(out);
    }

    private static String pgArray(List<String> values) {
        return "{" + String.join(",", values) + "}";
    }

    /** Fire and forget: a slow or broken receiver must never delay or fail the action that triggered it. */
    @Override
    public void emit(String organizationId, String event, Map<String, Object> payload) {
        executor.submit(() -> {
            try {
                var endpoints = db.rows("""
                        SELECT "id","organizationId","url","secret" FROM "WebhookEndpoint"
                        WHERE "organizationId" = :org AND "active" = true AND :ev = ANY("events")
                        """, Db.params("org", organizationId, "ev", event));
                for (var endpoint : endpoints) deliver(endpoint, event, payload);
            } catch (Exception e) {
                log.warn("Webhook dispatch failed: {}", e.getMessage());
            }
        });
    }

    private Map<String, Object> deliver(Map<String, Object> endpoint, String event, Map<String, Object> data) {
        long started = System.currentTimeMillis();
        Integer status = null;
        String error = null;
        try {
            Map<String, Object> envelope = new LinkedHashMap<>();
            envelope.put("id", "evt_" + SessionTokens.randomToken(8).replaceAll("[^A-Za-z0-9]", "a").toLowerCase());
            envelope.put("event", event);
            envelope.put("createdAt", Instant.now().toString());
            envelope.put("data", data);
            String body = mapper.writeValueAsString(envelope);
            String timestamp = String.valueOf(Instant.now().getEpochSecond());
            String url = (String) endpoint.get("url");
            // Re-checked at send time so a host that later resolves to a private address is still refused.
            String problem = WebhookSigning.urlProblem(url, allowLocal());
            if (problem != null) throw new IllegalStateException(problem);
            HttpResponse<Void> response = client.send(HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT)
                    .header("Content-Type", "application/json").header("User-Agent", "CitiSphere-Webhooks/1")
                    .header("X-CitiSphere-Event", event).header("X-CitiSphere-Timestamp", timestamp)
                    .header("X-CitiSphere-Signature", WebhookSigning.sign((String) endpoint.get("secret"), timestamp, body))
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.discarding());
            status = response.statusCode();
            if (status < 200 || status >= 300) error = "Receiver answered " + status;
        } catch (Exception e) {
            String m = e.getMessage() == null ? "Delivery failed" : e.getMessage();
            error = m.length() > 200 ? m.substring(0, 200) : m;
        }
        boolean success = error == null;
        try {
            db.insert("WebhookDelivery", Db.row("organizationId", endpoint.get("organizationId"), "endpointId", endpoint.get("id"), "event", event,
                    "success", success, "responseStatus", status, "error", error, "durationMs", (int) (System.currentTimeMillis() - started), "createdAt", Db.NOW));
        } catch (Exception ignored) {
            // delivery logging is best effort
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("success", success);
        out.put("responseStatus", status);
        out.put("error", error);
        return out;
    }
    public Map<String, Object> list() {
        AuthContext auth = hr();
        var endpoints = db.rows("""
                SELECT "id","url",to_jsonb("events") AS "events","active","createdAt" FROM "WebhookEndpoint"
                WHERE "organizationId" = :org ORDER BY "createdAt" DESC
                """, Db.params("org", auth.organizationId()));
        var recent = db.rows("""
                SELECT "id","endpointId","event","success","responseStatus","error","durationMs","createdAt" FROM "WebhookDelivery"
                WHERE "organizationId" = :org ORDER BY "createdAt" DESC LIMIT 25
                """, Db.params("org", auth.organizationId()));
        return Db.row("endpoints", endpoints, "recentDeliveries", recent);
    }

    public List<String> eventList() {
        hr();
        return WebhookSigning.EVENTS;
    }

    @Transactional
    public Map<String, Object> create(JsonNode json) {
        AuthContext auth = hr();
        Body in = Body.of(json);
        String url = in.req("url", 500);
        List<String> events = events(in, "events", true);
        String problem = WebhookSigning.urlProblem(url, allowLocal());
        if (problem != null) throw ApiException.badRequest(problem);
        if (db.count("SELECT count(*) FROM \"WebhookEndpoint\" WHERE \"organizationId\" = :org", Db.params("org", auth.organizationId())) >= 10) {
            throw ApiException.badRequest("A company can have up to 10 webhook endpoints");
        }
        String secret = "whsec_" + SessionTokens.randomToken(24).replaceAll("[^A-Za-z0-9]", "a").toLowerCase();
        String id = Ids.newId();
        db.update("""
                INSERT INTO "WebhookEndpoint" ("id","organizationId","url","secret","events","active","createdAt","updatedAt")
                VALUES (:id,:org,:url,:secret,CAST(:ev AS text[]),true,now(),now())
                """, Db.params("id", id, "org", auth.organizationId(), "url", url, "secret", secret, "ev", pgArray(events)));
        audit.record(auth.organizationId(), auth.userId(), "WEBHOOK_CREATED", "WebhookEndpoint", id, null);
        return Db.row("id", id, "url", url, "events", events, "active", true, "secret", secret);
    }

    @Transactional
    public Map<String, Object> update(String id, JsonNode json) {
        AuthContext auth = hr();
        Body in = Body.of(json);
        Boolean active = in.bool("active");
        List<String> events = events(in, "events", false);
        if (db.count("SELECT count(*) FROM \"WebhookEndpoint\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Webhook not found");
        }
        db.update("""
                UPDATE "WebhookEndpoint" SET "active" = COALESCE(:a, "active"), "events" = COALESCE(CAST(:ev AS text[]), "events"), "updatedAt" = now() WHERE "id" = :id
                """, Db.params("a", active, "ev", events == null ? null : pgArray(events), "id", id));
        audit.record(auth.organizationId(), auth.userId(), "WEBHOOK_UPDATED", "WebhookEndpoint", id, null);
        return db.one("SELECT \"id\",\"url\",to_jsonb(\"events\") AS \"events\",\"active\" FROM \"WebhookEndpoint\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> remove(String id) {
        AuthContext auth = hr();
        if (db.update("DELETE FROM \"WebhookEndpoint\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Webhook not found");
        }
        audit.record(auth.organizationId(), auth.userId(), "WEBHOOK_DELETED", "WebhookEndpoint", id, null);
        return Map.of("deleted", true);
    }

    public Map<String, Object> test(String id) {
        AuthContext auth = hr();
        var endpoint = db.one("SELECT \"id\",\"organizationId\",\"url\",\"secret\" FROM \"WebhookEndpoint\" WHERE \"id\" = :id AND \"organizationId\" = :org",
                Db.params("id", id, "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Webhook not found"));
        return deliver(endpoint, "webhook.test", Map.of("message", "This is a test delivery from CitiSphere."));
    }
}
