package com.citisphere.core.search;

import com.citisphere.core.common.Db;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class SearchService {


    private final Db db;

    public SearchService(Db db) {
        this.db = db;
    }

    private static Map<String, Object> hit(Object id, String type, String title, String detail, String destination) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("type", type);
        m.put("title", title);
        m.put("detail", detail);
        m.put("destination", destination);
        return m;
    }

    private static String like(String q) {
        return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }
    public List<Map<String, Object>> search(AuthContext auth, String raw) {
        String query = raw.trim();
        if (query.length() > 100) query = query.substring(0, 100);
        if (query.length() < 2) return List.of();
        boolean isHr = auth.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
        String departmentId = auth.roles().stream()
                .filter(r -> r.role() == RoleCode.EXECUTIVE && r.scope() == ScopeType.DEPARTMENT)
                .map(AuthContext.RoleView::departmentId).findFirst().orElse(null);
        var p = Db.params("org", auth.organizationId(), "q", like(query), "emp", auth.employeeId(), "dept", departmentId);
        String scope = isHr ? "" : departmentId != null ? " AND \"departmentId\" = :dept" : " AND \"id\" = :emp";
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT "id","firstName","lastName","jobTitle","workEmail" FROM "Employee"
                WHERE "organizationId" = :org""" + scope + """
                 AND ("firstName" ILIKE :q OR "lastName" ILIKE :q OR "workEmail" ILIKE :q OR "jobTitle" ILIKE :q)
                LIMIT 12
                """, p)) {
            out.add(hit(r.get("id"), "PERSON", r.get("firstName") + " " + r.get("lastName"), r.get("jobTitle") + " · " + r.get("workEmail"), "people"));
        }
        String docScope = isHr ? "" : " AND \"employeeId\" = :emp";
        for (var r : db.rows("""
                SELECT "id","title","fileName","category" FROM "EmployeeDocument"
                WHERE "organizationId" = :org""" + docScope + """
                 AND ("title" ILIKE :q OR "fileName" ILIKE :q) LIMIT 12
                """, p)) {
            out.add(hit(r.get("id"), "DOCUMENT", (String) r.get("title"), r.get("category") + " · " + r.get("fileName"), "documents"));
        }
        if (isHr || departmentId != null) {
            String jobScope = departmentId != null && !isHr ? " AND \"departmentId\" = :dept" : "";
            for (var r : db.rows("""
                    SELECT "id","title","location","status" FROM "JobOpening"
                    WHERE "organizationId" = :org""" + jobScope + """
                     AND ("title" ILIKE :q OR "description" ILIKE :q) LIMIT 12
                    """, p)) {
                out.add(hit(r.get("id"), "JOB", (String) r.get("title"), r.get("location") + " · " + r.get("status"), "recruitment"));
            }
        }
        return out;
    }
}
