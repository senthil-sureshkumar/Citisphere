package com.citisphere.core.access;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.security.AuthContext;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** Keeps HR decisions independent: HR cannot decide their own request while another HR can, and an organization never loses its last HR. */
@Component
public class IndependentDecision {

    private static final String ACTIVE_HR = """
            SELECT count(*) FROM "RoleAssignment" r
            JOIN "User" u ON u."id" = r."userId"
            JOIN "Employee" e ON e."userId" = u."id"
            WHERE r."organizationId" = :org AND r."role" = 'HR' AND r."scope" = 'ORGANIZATION'
              AND u."status" = 'ACTIVE' AND e."status" IN ('ACTIVE','LEAVE_OF_ABSENCE')
              AND r."userId" <> :user
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public IndependentDecision(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Nobody decides their own HR request while another HR can. */
    public void assertIndependent(AuthContext auth, String subjectEmployeeId, String action) {
        if (subjectEmployeeId == null || !subjectEmployeeId.equals(auth.employeeId())) return;
        Long others = jdbc.queryForObject(ACTIVE_HR,
                new MapSqlParameterSource("org", auth.organizationId()).addValue("user", auth.userId()), Long.class);
        if (others != null && others > 0) {
            throw ApiException.forbidden(action + " about yourself requires another HR colleague to make the decision");
        }
    }

    /** The tenant must keep one activated HR after this user loses HR access. */
    public void assertHrContinuity(String organizationId, String leavingUserId) {
        Long leaving = jdbc.queryForObject("""
                SELECT count(*) FROM "RoleAssignment"
                WHERE "organizationId" = :org AND "userId" = :user AND "role" = 'HR' AND "scope" = 'ORGANIZATION'
                """, new MapSqlParameterSource("org", organizationId).addValue("user", leavingUserId), Long.class);
        if (leaving == null || leaving == 0) return;
        Long remaining = jdbc.queryForObject(ACTIVE_HR,
                new MapSqlParameterSource("org", organizationId).addValue("user", leavingUserId), Long.class);
        if (remaining == null || remaining == 0) {
            throw ApiException.conflict("Assign another activated organization HR before removing the last HR access");
        }
    }
}
