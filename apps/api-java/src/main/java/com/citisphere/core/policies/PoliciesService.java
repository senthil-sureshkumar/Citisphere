package com.citisphere.core.policies;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Ids;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Any HR assignment (not only organization scope) may manage policies. */
@Service
public class PoliciesService {


    private final Db db;
    private final AuditWriter audit;

    public PoliciesService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR);
    }
    public List<Map<String, Object>> list(AuthContext auth) {
        String org = auth.organizationId();
        Map<String, List<Map<String, Object>>> mine = new HashMap<>();
        for (var r : db.rows("SELECT \"policyId\", \"acknowledgedAt\" FROM \"PolicyAcknowledgement\" WHERE \"organizationId\" = :org AND \"userId\" = :u",
                Db.params("org", org, "u", auth.userId()))) {
            mine.computeIfAbsent((String) r.get("policyId"), k -> new ArrayList<>()).add(Map.of("acknowledgedAt", r.get("acknowledgedAt")));
        }
        Map<String, Long> totals = new HashMap<>();
        for (var r : db.rows("SELECT \"policyId\", count(*) AS \"n\" FROM \"PolicyAcknowledgement\" WHERE \"organizationId\" = :org GROUP BY \"policyId\"", Db.params("org", org))) {
            totals.put((String) r.get("policyId"), ((Number) r.get("n")).longValue());
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var p : db.rows("SELECT * FROM \"CompanyPolicy\" WHERE \"organizationId\" = :org" + (isHr(auth) ? "" : " AND \"status\" = 'PUBLISHED'")
                + " ORDER BY \"status\" ASC, \"publishedAt\" DESC NULLS LAST, \"updatedAt\" DESC", Db.params("org", org))) {
            Map<String, Object> row = new LinkedHashMap<>(p);
            String id = (String) p.get("id");
            row.put("acknowledgements", mine.getOrDefault(id, List.of()));
            row.put("_count", Map.of("acknowledgements", totals.getOrDefault(id, 0L)));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> create(AuthContext auth, JsonNode json) {
        if (!isHr(auth)) throw ApiException.forbidden("HR access is required to create policies");
        Body in = Body.of(json);
        String code = in.pattern("code", "^[A-Z0-9_-]{2,30}$", true).trim().toUpperCase();
        String title = in.req("title", 180).trim();
        String summary = in.req("summary", 500).trim();
        String content = in.req("content", 30000).trim();
        Boolean ack = in.bool("requiresAcknowledgement");
        var latest = db.one("SELECT max(\"version\") AS \"v\" FROM \"CompanyPolicy\" WHERE \"organizationId\" = :org AND \"code\" = :c",
                Db.params("org", auth.organizationId(), "c", code));
        int version = latest.map(m -> m.get("v") == null ? 0 : ((Number) m.get("v")).intValue()).orElse(0) + 1;
        String id = db.insert("CompanyPolicy", Db.row("organizationId", auth.organizationId(), "createdByUserId", auth.userId(), "code", code,
                "title", title, "summary", summary, "content", content, "version", version, "status", "DRAFT",
                "requiresAcknowledgement", ack == null || ack, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "POLICY_DRAFT_CREATED", "CompanyPolicy", id, Map.of("code", code, "version", version));
        return db.one("SELECT * FROM \"CompanyPolicy\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> publish(AuthContext auth, String id) {
        if (!isHr(auth)) throw ApiException.forbidden("HR access is required to publish policies");
        String org = auth.organizationId();
        var policy = db.one("SELECT * FROM \"CompanyPolicy\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Policy not found"));
        if (!"DRAFT".equals(String.valueOf(policy.get("status")))) throw ApiException.badRequest("Only draft policies can be published");
        db.update("UPDATE \"CompanyPolicy\" SET \"status\" = 'ARCHIVED', \"updatedAt\" = now() WHERE \"organizationId\" = :org AND \"code\" = :c AND \"status\" = 'PUBLISHED'",
                Db.params("org", org, "c", policy.get("code")));
        db.update("UPDATE \"CompanyPolicy\" SET \"status\" = 'PUBLISHED', \"publishedAt\" = now(), \"updatedAt\" = now() WHERE \"id\" = :id", Db.params("id", id));
        if (Boolean.TRUE.equals(policy.get("requiresAcknowledgement"))) {
            db.update("""
                    INSERT INTO "Notification" ("id","organizationId","userId","title","body","href","status","createdAt")
                    SELECT replace(gen_random_uuid()::text, '-', ''), u."organizationId", u."id", 'Policy acknowledgement required',
                           :body, '/workspace/policies', 'UNREAD', now()
                    FROM "User" u WHERE u."organizationId" = :org AND u."status" = 'ACTIVE'
                    """, Db.params("body", policy.get("title") + " version " + policy.get("version") + " is ready for review.", "org", org));
        }
        audit.record(org, auth.userId(), "POLICY_PUBLISHED", "CompanyPolicy", id, Map.of("code", policy.get("code"), "version", policy.get("version")));
        return db.one("SELECT * FROM \"CompanyPolicy\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> acknowledge(AuthContext auth, String id) {
        String org = auth.organizationId();
        var policy = db.one("SELECT * FROM \"CompanyPolicy\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" = 'PUBLISHED'", Db.params("id", id, "org", org))
                .orElseThrow(() -> ApiException.notFound("Published policy not found"));
        db.update("""
                INSERT INTO "PolicyAcknowledgement" ("id","organizationId","policyId","userId","acknowledgedAt") VALUES (:id,:org,:p,:u,now())
                ON CONFLICT ("organizationId","policyId","userId") DO NOTHING
                """, Db.params("id", Ids.newId(), "org", org, "p", id, "u", auth.userId()));
        var ack = db.one("SELECT * FROM \"PolicyAcknowledgement\" WHERE \"organizationId\" = :org AND \"policyId\" = :p AND \"userId\" = :u",
                Db.params("org", org, "p", id, "u", auth.userId())).orElseThrow();
        audit.record(org, auth.userId(), "POLICY_ACKNOWLEDGED", "CompanyPolicy", id, Map.of("version", policy.get("version")));
        return ack;
    }
}
