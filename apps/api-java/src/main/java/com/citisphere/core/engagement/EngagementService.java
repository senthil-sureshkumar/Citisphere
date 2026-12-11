package com.citisphere.core.engagement;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.common.Runtime;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.SessionTokens;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * only a keyed hash of (org, pulse, user) is stored, results stay
 * hidden until a pulse closes and only appear above a minimum response count.
 */
@Service
public class EngagementService {


    private final Db db;
    private final AuditWriter audit;

    public EngagementService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static String respondentHash(AuthContext auth, String pulseId) {
        String configured = System.getenv("ENGAGEMENT_ANONYMITY_SECRET");
        if (Runtime.isProductionLike() && (configured == null || configured.length() < 32)) {
            throw new IllegalStateException("ENGAGEMENT_ANONYMITY_SECRET must contain at least 32 characters");
        }
        String secret = configured == null || configured.isEmpty() ? "local-only-engagement-secret" : configured;
        return SessionTokens.sha256Hex(secret + ":" + auth.organizationId() + ":" + pulseId + ":" + auth.userId());
    }
    public List<Map<String, Object>> list(AuthContext auth) {
        String org = auth.organizationId();
        boolean hr = Access.isOrganizationHr(auth);
        List<Map<String, Object>> pulses = db.rows("""
                SELECT p.*, (SELECT count(*) FROM "EngagementResponse" r WHERE r."pulseId" = p."id") AS "n" FROM "EngagementPulse" p
                WHERE p."organizationId" = :org""" + (hr ? "" : " AND p.\"status\" IN ('OPEN','CLOSED')") + " ORDER BY p.\"closesAt\" DESC", Db.params("org", org));
        Set<String> responded = new HashSet<>();
        if (!pulses.isEmpty()) {
            Map<String, String> hashToPulse = new LinkedHashMap<>();
            for (var p : pulses) hashToPulse.put(respondentHash(auth, (String) p.get("id")), (String) p.get("id"));
            for (var r : db.rows("SELECT \"pulseId\" FROM \"EngagementResponse\" WHERE \"organizationId\" = :org AND \"respondentHash\" IN (:h)",
                    Db.params("org", org, "h", new ArrayList<>(hashToPulse.keySet())))) {
                responded.add((String) r.get("pulseId"));
            }
        }
        boolean analytics = auth.roles().stream().anyMatch(a -> a.role() == RoleCode.HR || a.role() == RoleCode.EXECUTIVE);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var p : pulses) {
            Map<String, Object> row = new LinkedHashMap<>(p);
            Object n = row.remove("n");
            if (analytics) row.put("_count", Map.of("responses", n));
            row.put("responded", responded.contains((String) p.get("id")));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        Access.requireOrganizationHr(auth);
        Body in = Body.of(json);
        String title = in.req("title", 160).trim();
        String question = in.req("question", 500).trim();
        Instant opens = in.date("opensAt", true);
        Instant closes = in.date("closesAt", true);
        Integer min = in.has("minimumResponses") && !in.isNull("minimumResponses") ? in.integer("minimumResponses") : Integer.valueOf(3);
        if (min == null || min < 3 || min > 50) throw ApiException.badRequest("minimumResponses must be between 3 and 50");
        if (!closes.isAfter(opens)) throw ApiException.badRequest("Close date must be after the open date");
        String id = db.insert("EngagementPulse", Db.row("organizationId", auth.organizationId(), "createdByUserId", auth.userId(), "title", title,
                "question", question, "opensAt", opens, "closesAt", closes, "minimumResponses", min, "status", "DRAFT", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "ENGAGEMENT_PULSE_CREATED", "EngagementPulse", id, Map.of("minimumResponses", min));
        return db.one("SELECT * FROM \"EngagementPulse\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> update(AuthContext auth, String id, JsonNode json) {
        Access.requireOrganizationHr(auth);
        String status = Body.of(json).oneOf("status", true, "DRAFT", "OPEN", "CLOSED");
        var pulse = db.one("SELECT * FROM \"EngagementPulse\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Engagement pulse not found"));
        if ("CLOSED".equals(String.valueOf(pulse.get("status")))) throw ApiException.badRequest("Closed pulses cannot be reopened");
        boolean closeNow = status.equals("CLOSED") && ((Instant) pulse.get("closesAt")).isAfter(Instant.now());
        db.update("UPDATE \"EngagementPulse\" SET \"status\" = CAST(:s AS \"EngagementPulseStatus\"), \"closesAt\" = CASE WHEN :c THEN now() ELSE \"closesAt\" END, \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("s", status, "c", closeNow, "id", id));
        audit.record(auth.organizationId(), auth.userId(), "ENGAGEMENT_PULSE_" + status, "EngagementPulse", id, null);
        return db.one("SELECT * FROM \"EngagementPulse\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> respond(AuthContext auth, String id, JsonNode json) {
        Body in = Body.of(json);
        Integer score = in.integer("score");
        if (score == null || score < 1 || score > 5) throw ApiException.badRequest("score must be an integer between 1 and 5");
        String comment = in.opt("comment", 1000);
        var pulse = db.one("SELECT * FROM \"EngagementPulse\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Engagement pulse not found"));
        Instant now = Instant.now();
        if (!"OPEN".equals(String.valueOf(pulse.get("status"))) || now.isBefore((Instant) pulse.get("opensAt")) || now.isAfter((Instant) pulse.get("closesAt"))) {
            throw ApiException.badRequest("This engagement pulse is not accepting responses");
        }
        int inserted = db.update("""
                INSERT INTO "EngagementResponse" ("id","organizationId","pulseId","departmentId","respondentHash","score","comment","createdAt")
                VALUES (:id,:org,:p,:d,:h,:s,:c,now()) ON CONFLICT DO NOTHING
                """, Db.params("id", Ids.newId(), "org", auth.organizationId(), "p", id, "d", auth.departmentId(), "h", respondentHash(auth, id),
                "s", score, "c", comment == null || comment.isBlank() ? null : comment.trim()));
        if (inserted == 0) throw ApiException.conflict("You have already responded to this pulse");
        return Map.of("submitted", true, "anonymous", true);
    }

    public Map<String, Object> analytics(AuthContext auth, String id) {
        Access.Scope access = Access.resolve(auth, java.util.EnumSet.of(RoleCode.HR, RoleCode.EXECUTIVE));
        String dept = access.kind() == Access.Kind.DEPARTMENT ? access.departmentId() : null;
        var pulse = db.one("SELECT * FROM \"EngagementPulse\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Engagement pulse not found"));
        var responses = db.rows("SELECT \"score\",\"comment\" FROM \"EngagementResponse\" WHERE \"pulseId\" = :id" + (dept != null ? " AND \"departmentId\" = :d" : ""),
                Db.params("id", id, "d", dept));
        int count = responses.size();
        String status = String.valueOf(pulse.get("status"));
        int minimum = ((Number) pulse.get("minimumResponses")).intValue();
        boolean closed = status.equals("CLOSED") || (status.equals("OPEN") && !((Instant) pulse.get("closesAt")).isAfter(Instant.now()));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pulseId", id);
        out.put("responseCount", count);
        if (!closed) {
            out.put("available", false);
            out.put("state", "HIDDEN_UNTIL_CLOSED");
            out.put("message", "Results are hidden until this pulse closes.");
            return out;
        }
        out.put("minimumResponses", minimum);
        if (count < minimum) {
            out.put("available", false);
            out.put("state", "BELOW_THRESHOLD");
            out.put("message", "This pulse closed with fewer than the " + minimum + " responses needed to protect anonymity, so its results stay hidden.");
            return out;
        }
        List<Map<String, Object>> distribution = new ArrayList<>();
        double sum = 0;
        for (int s = 1; s <= 5; s++) {
            int n = 0;
            for (var r : responses) if (((Number) r.get("score")).intValue() == s) n++;
            distribution.add(Map.of("score", s, "count", n));
        }
        for (var r : responses) sum += ((Number) r.get("score")).doubleValue();
        out.put("available", true);
        out.put("state", "AVAILABLE");
        out.put("average", Math.round(sum / count * 100) / 100.0);
        out.put("distribution", distribution);
        List<String> comments = new ArrayList<>();
        if (count >= Math.max(5, minimum)) {
            for (var r : responses) if (r.get("comment") != null && !((String) r.get("comment")).isEmpty()) comments.add((String) r.get("comment"));
            java.util.Collections.sort(comments);
        }
        out.put("comments", comments);
        return out;
    }
}
