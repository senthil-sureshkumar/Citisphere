package com.citisphere.core.common;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

/** An organization's own calendar: attendance days and onboarding due dates are counted in its time zone, not UTC. */
@Component
public class OrgTime {

    private final Db db;

    public OrgTime(Db db) {
        this.db = db;
    }

    public String zone(String organizationId) {
        return db.one("SELECT \"timezone\" FROM \"Organization\" WHERE \"id\" = :id", Db.params("id", organizationId)).map(m -> (String) m.get("timezone"))
                .orElseThrow(() -> ApiException.notFound("Organization not found"));
    }

    public LocalDate workDate(String organizationId, Instant at) {
        try {
            return at.atZone(ZoneId.of(zone(organizationId))).toLocalDate();
        } catch (DateTimeException e) {
            throw ApiException.badRequest("The organization timezone is not configured correctly");
        }
    }
}
