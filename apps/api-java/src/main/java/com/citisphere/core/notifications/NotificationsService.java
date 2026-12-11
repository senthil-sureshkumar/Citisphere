package com.citisphere.core.notifications;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Db;
import com.citisphere.core.security.AuthContext;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/** In-app notifications for the signed-in user. */
@Service
public class NotificationsService {


    private final Db db;

    public NotificationsService(Db db) {
        this.db = db;
    }
    public List<Map<String, Object>> list(AuthContext auth) {
        return db.rows("""
                SELECT * FROM "Notification" WHERE "organizationId" = :org AND "userId" = :u
                ORDER BY "createdAt" DESC LIMIT 50
                """, Db.params("org", auth.organizationId(), "u", auth.userId()));
    }

    public Map<String, Object> readAll(AuthContext auth) {
        int count = db.update("""
                UPDATE "Notification" SET "status" = 'READ', "readAt" = now()
                WHERE "organizationId" = :org AND "userId" = :u AND "status" <> 'READ'
                """, Db.params("org", auth.organizationId(), "u", auth.userId()));
        return Map.of("count", count);
    }

    public Map<String, Object> read(AuthContext auth, String id) {
        int updated = db.update("""
                UPDATE "Notification" SET "status" = 'READ', "readAt" = now()
                WHERE "id" = :id AND "organizationId" = :org AND "userId" = :u
                """, Db.params("id", id, "org", auth.organizationId(), "u", auth.userId()));
        if (updated == 0) throw ApiException.notFound("Notification not found");
        return db.one("SELECT * FROM \"Notification\" WHERE \"id\" = :id", Db.params("id", id)).orElseThrow();
    }
}
