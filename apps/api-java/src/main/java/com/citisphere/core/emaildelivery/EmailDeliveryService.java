package com.citisphere.core.emaildelivery;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** HR can see delivery state and requeue failed or waiting messages. */
@Service
public class EmailDeliveryService {


    private final Db db;
    private final AuditWriter audit;

    public EmailDeliveryService(Db db, AuditWriter audit) {
        this.db = db;
        this.audit = audit;
    }

    private static AuthContext hr() {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, RoleCode.HR);
        return auth;
    }
    public Map<String, Object> summary() {
        AuthContext auth = hr();
        Map<String, Object> counts = new LinkedHashMap<>();
        for (var r : db.rows("SELECT \"status\", count(*) AS \"n\" FROM \"EmailOutbox\" WHERE \"organizationId\" = :org GROUP BY \"status\"", Db.params("org", auth.organizationId()))) {
            counts.put(String.valueOf(r.get("status")), r.get("n"));
        }
        var recent = db.rows("""
                SELECT "id","recipient","subject","template","status","attempts","lastError","sentAt","nextAttemptAt","createdAt" FROM "EmailOutbox"
                WHERE "organizationId" = :org ORDER BY "createdAt" DESC LIMIT 30
                """, Db.params("org", auth.organizationId()));
        return Db.row("counts", counts, "recent", recent);
    }

    @Transactional
    public Map<String, Object> retry(String id) {
        AuthContext auth = hr();
        var message = db.one("SELECT * FROM \"EmailOutbox\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Email delivery record not found"));
        String status = String.valueOf(message.get("status"));
        if (!status.equals("FAILED") && !status.equals("PENDING")) throw ApiException.badRequest("Only a failed or waiting email can be retried");
        if (message.get("payload") instanceof JsonNode p && p.path("redacted").asBoolean(false)) {
            throw ApiException.badRequest("This message held a single-use code or link that has been removed. Resend the invitation or request a new code.");
        }
        int n = db.update("""
                UPDATE "EmailOutbox" SET "status" = 'PENDING', "attempts" = 0, "nextAttemptAt" = now(), "lastError" = NULL, "updatedAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "status" = CAST(:s AS "EmailStatus")
                """, Db.params("id", id, "org", auth.organizationId(), "s", status));
        if (n != 1) throw ApiException.badRequest("This email changed status. Refresh and try again.");
        audit.record(auth.organizationId(), auth.userId(), "EMAIL_DELIVERY_REQUEUED", "EmailOutbox", id, null);
        return Map.of("id", id, "status", "PENDING");
    }
}
