package com.citisphere.core.accessrequests;

import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import org.springframework.stereotype.Service;

/** Public "request access" form. Always answers the same way so it cannot reveal which emails or companies are known. */
@Service
public class AccessRequestsService {


    private final Db db;

    public AccessRequestsService(Db db) {
        this.db = db;
    }
    public Map<String, Object> submit(JsonNode json) {
        Body in = Body.of(json);
        String fullName = in.req("fullName", 120).trim();
        String email = in.email("workEmail", true).trim().toLowerCase();
        if (email.length() > 254) throw com.citisphere.core.common.ApiException.badRequest("workEmail must be shorter than or equal to 254 characters");
        String company = in.req("companyName", 160).trim();
        String size = in.oneOf("companySize", true, "1-50", "51-200", "201-1000", "1000+");
        String plan = in.oneOf("planInterest", false, "TEAM", "STARTER", "PROFESSIONAL", "ENTERPRISE", "NOT_SURE");
        String message = in.opt("message", 1000);
        String website = in.opt("website", 200);
        if (website != null && !website.trim().isEmpty()) return Map.of("received", true); // honeypot
        long recent = db.count("""
                SELECT count(*) FROM "AccessRequest" WHERE "workEmail" = :e AND "status" = 'NEW' AND "createdAt" >= now() - interval '24 hours'
                """, Db.params("e", email));
        if (recent == 0) {
            db.insert("AccessRequest", Db.row("fullName", fullName, "workEmail", email, "companyName", company, "companySize", size, "planInterest", plan,
                    "message", message == null || message.isBlank() ? null : message.trim(), "status", "NEW", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        }
        return Map.of("received", true);
    }
}
