package com.citisphere.core.audit;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class AuditService {


    private final Db db;

    public AuditService(Db db) {
        this.db = db;
    }
    public List<Map<String, Object>> list(AuthContext auth) {
        Access.requireRole(auth, RoleCode.HR);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : db.rows("""
                SELECT a.*, u."email" AS "x_email", e."firstName" AS "x_first", e."lastName" AS "x_last"
                FROM "AuditLog" a LEFT JOIN "User" u ON u."id" = a."actorUserId" LEFT JOIN "Employee" e ON e."userId" = u."id"
                WHERE a."organizationId" = :org ORDER BY a."createdAt" DESC LIMIT 100
                """, Db.params("org", auth.organizationId()))) {
            Map<String, Object> row = new LinkedHashMap<>(r);
            String email = (String) row.remove("x_email");
            Object first = row.remove("x_first");
            Object last = row.remove("x_last");
            if (email == null) {
                row.put("actor", null);
            } else {
                Map<String, Object> actor = new LinkedHashMap<>();
                actor.put("email", email);
                actor.put("employee", first == null ? null : Map.of("firstName", first, "lastName", last));
                row.put("actor", actor);
            }
            out.add(row);
        }
        return out;
    }
}
