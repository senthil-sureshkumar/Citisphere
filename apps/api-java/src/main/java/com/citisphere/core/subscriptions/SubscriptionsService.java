package com.citisphere.core.subscriptions;

import com.citisphere.core.common.Db;
import com.citisphere.core.security.AuthContext;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class SubscriptionsService {


    private final Db db;

    public SubscriptionsService(Db db) {
        this.db = db;
    }

    private static Map<String, Object> plan(String code, String name, Integer limit, String... features) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("name", name);
        m.put("employeeLimit", limit);
        m.put("features", List.of(features));
        return m;
    }
    public List<Map<String, Object>> plans() {
        List<Map<String, Object>> out = new ArrayList<>();
        out.add(plan("TEAM", "Team", 25, "Employee records", "Attendance", "Leave", "Documents"));
        out.add(plan("STARTER", "Starter", 75, "Team features", "Recruitment", "Onboarding", "Goals"));
        out.add(plan("PROFESSIONAL", "Professional", 500, "Starter features", "Payroll", "Performance", "Learning", "Workforce analytics"));
        out.add(plan("ENTERPRISE", "Enterprise", null, "Professional features", "Advanced controls", "SSO readiness", "Priority support"));
        return out;
    }

    public Map<String, Object> current(AuthContext auth) {
        // Provider identifiers are operational data and are not returned to tenant users.
        return db.one("""
                SELECT "id","organizationId","plan","status","employeeLimit","currentPeriodStart","currentPeriodEnd","createdAt","updatedAt"
                FROM "Subscription" WHERE "organizationId" = :org ORDER BY "createdAt" DESC LIMIT 1
                """, Db.params("org", auth.organizationId())).orElse(null);
    }
}
