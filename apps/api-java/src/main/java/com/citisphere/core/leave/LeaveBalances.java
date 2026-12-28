package com.citisphere.core.leave;

import com.citisphere.core.common.Db;
import java.util.Collection;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Leave balances are one row per employee, policy and year. A new year starts from the policy's yearly allowance,
 * with no carry-over. Rows that already exist are left alone, so this is safe to call more than once.
 */
@Component
public class LeaveBalances {
    private final Db db;

    public LeaveBalances(Db db) {
        this.db = db;
    }

    /** Only the current and the next year can be opened on demand. */
    static List<Integer> openYears(Collection<Integer> requested, int current) {
        return requested.stream().filter(y -> y == current || y == current + 1).toList();
    }

    public void ensure(String org, String employeeId, Collection<Integer> years) {
        for (int year : years) {
            db.update("""
                    INSERT INTO "LeaveBalance" ("id","organizationId","employeeId","policyId","year","entitled")
                    SELECT replace(gen_random_uuid()::text, '-', ''), p."organizationId", :emp, p."id", :year, p."annualDays"
                    FROM "LeavePolicy" p WHERE p."organizationId" = :org AND p."active"
                    ON CONFLICT ("organizationId","employeeId","policyId","year") DO NOTHING
                    """, Db.params("org", org, "emp", employeeId, "year", year));
        }
    }
}
