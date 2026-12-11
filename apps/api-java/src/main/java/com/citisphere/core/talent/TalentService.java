package com.citisphere.core.talent;

import com.citisphere.core.access.IndependentDecision;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Body;
import com.citisphere.core.common.Db;
import com.citisphere.core.domain.CourseStatus;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.domain.ScopeType;
import com.citisphere.core.security.AuthContext;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.citisphere.core.common.Rows;

/** Goals, performance reviews, courses and enrollments. */
@Service
public class TalentService {


    private final Db db;
    private final AuditWriter audit;
    private final IndependentDecision independent;

    public TalentService(Db db, AuditWriter audit, IndependentDecision independent) {
        this.db = db;
        this.audit = audit;
        this.independent = independent;
    }

    private static boolean isHr(AuthContext a) {
        return a.roles().stream().anyMatch(r -> r.role() == RoleCode.HR && r.scope() == ScopeType.ORGANIZATION);
    }

    private static void ensureHr(AuthContext a) {
        if (!isHr(a)) throw ApiException.forbidden("Organization HR access is required");
    }

    private static String goalStatus(int progress, LocalDate target, String current) {
        if ("CANCELED".equals(current)) return "CANCELED";
        if (progress >= 100) return "COMPLETED";
        if (target.isBefore(LocalDate.now(ZoneOffset.UTC))) return "AT_RISK";
        return progress <= 0 ? "NOT_STARTED" : "IN_PROGRESS";
    }

    private static LocalDate goalTarget(Body in, String key) {
        LocalDate target = in.localDate(key, true);
        if (target.isBefore(LocalDate.now(ZoneOffset.UTC))) throw ApiException.badRequest("Goal due date cannot be in the past");
        return target;
    }

    private static int progress(Body in) {
        Integer v = in.integer("progress");
        if (v == null || v < 0 || v > 100) throw ApiException.badRequest("progress must be an integer between 0 and 100");
        return v;
    }

    private static Integer duration(Body in, boolean required) {
        Integer v = in.integer("durationMinutes");
        if (v == null) {
            if (required) throw ApiException.badRequest("durationMinutes must be an integer number");
            return null;
        }
        if (v < 5 || v > 10000) throw ApiException.badRequest("durationMinutes must be between 5 and 10000");
        return v;
    }
    public List<Map<String, Object>> goals(AuthContext auth, String scope) {
        boolean selfOnly = "mine".equals(scope);
        String where = selfOnly || !isHr(auth) ? " AND g.\"employeeId\" = :emp" : "";
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT g.*, e."id" AS "e_id", e."firstName" AS "e_firstName", e."lastName" AS "e_lastName", e."jobTitle" AS "e_jobTitle"
                FROM "PerformanceGoal" g JOIN "Employee" e ON e."id" = g."employeeId" WHERE g."organizationId" = :org""" + where
                + " ORDER BY g.\"targetDate\" ASC", Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> goal = Rows.strip(r, "e_");
            LocalDate target = ((Instant) r.get("targetDate")).atZone(ZoneOffset.UTC).toLocalDate();
            goal.put("status", goalStatus(((Number) r.get("progress")).intValue(), target, String.valueOf(r.get("status"))));
            goal.put("employee", Rows.pick(r, "e_", "id", "firstName", "lastName", "jobTitle"));
            out.add(goal);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createGoal(AuthContext auth, JsonNode json) {
        ensureHr(auth);
        Body in = Body.of(json);
        String employeeId = in.req("employeeId", 200);
        String title = in.req("title", 160).trim();
        String description = in.req("description", 1500).trim();
        String criteria = in.opt("successCriteria", 1500);
        LocalDate target = goalTarget(in, "targetDate");
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", employeeId, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Employee not found");
        }
        String id = db.insert("PerformanceGoal", Db.row("organizationId", auth.organizationId(), "employeeId", employeeId, "title", title,
                "description", description, "successCriteria", criteria == null || criteria.isBlank() ? null : criteria.trim(), "source", "ASSIGNED",
                "status", "NOT_STARTED", "progress", 0, "targetDate", target, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "PERFORMANCE_GOAL_CREATED", "PerformanceGoal", id, null);
        return db.byId("PerformanceGoal", id);
    }

    @Transactional
    public Map<String, Object> createMyGoal(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String title = in.req("title", 160).trim();
        String description = in.req("description", 1500).trim();
        String criteria = in.req("successCriteria", 1500).trim();
        LocalDate target = goalTarget(in, "targetDate");
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", auth.employeeId(), "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Employee profile not found");
        }
        String id = db.insert("PerformanceGoal", Db.row("organizationId", auth.organizationId(), "employeeId", auth.employeeId(), "title", title,
                "description", description, "successCriteria", criteria, "source", "PERSONAL", "status", "NOT_STARTED", "progress", 0,
                "targetDate", target, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        audit.record(auth.organizationId(), auth.userId(), "PERSONAL_GOAL_CREATED", "PerformanceGoal", id, null);
        return db.byId("PerformanceGoal", id);
    }

    @Transactional
    public Map<String, Object> updateGoal(AuthContext auth, String id, JsonNode json) {
        int progress = progress(Body.of(json));
        var goal = db.one("SELECT * FROM \"PerformanceGoal\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Goal not found"));
        if (!goal.get("employeeId").equals(auth.employeeId()) && !isHr(auth)) throw ApiException.forbidden("Goal is outside your scope");
        if ("CANCELED".equals(String.valueOf(goal.get("status")))) throw ApiException.conflict("A canceled goal cannot be updated");
        String status = goalStatus(progress, ((Instant) goal.get("targetDate")).atZone(ZoneOffset.UTC).toLocalDate(), null);
        db.update("UPDATE \"PerformanceGoal\" SET \"progress\" = :p, \"status\" = CAST(:s AS \"GoalStatus\"), \"updatedAt\" = now() WHERE \"id\" = :id",
                Db.params("p", progress, "s", status, "id", id));
        audit.record(auth.organizationId(), auth.userId(), "PERFORMANCE_GOAL_UPDATED", "PerformanceGoal", id, Map.of("progress", progress, "status", status));
        return db.byId("PerformanceGoal", id);
    }

    public List<Map<String, Object>> reviews(AuthContext auth, String scope) {
        String where = "mine".equals(scope) || !isHr(auth) ? " AND v.\"employeeId\" = :emp" : "";
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT v.*, e."id" AS "e_id", e."firstName" AS "e_firstName", e."lastName" AS "e_lastName", e."jobTitle" AS "e_jobTitle", e."managerId" AS "e_managerId"
                FROM "PerformanceReview" v JOIN "Employee" e ON e."id" = v."employeeId" WHERE v."organizationId" = :org""" + where
                + " ORDER BY v.\"dueDate\" ASC", Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> review = Rows.strip(r, "e_");
            review.put("employee", Rows.pick(r, "e_", "id", "firstName", "lastName", "jobTitle", "managerId"));
            out.add(review);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createReview(AuthContext auth, JsonNode json) {
        ensureHr(auth);
        Body in = Body.of(json);
        String employeeId = in.req("employeeId", 200);
        String cycle = in.req("cycleName", 200).trim();
        LocalDate due = in.localDate("dueDate", true);
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", employeeId, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Employee not found");
        }
        if (db.count("SELECT count(*) FROM \"PerformanceReview\" WHERE \"organizationId\" = :org AND \"employeeId\" = :e AND \"cycleName\" = :c",
                Db.params("org", auth.organizationId(), "e", employeeId, "c", cycle)) > 0) {
            throw ApiException.conflict("A review for this employee and cycle already exists");
        }
        String id = db.insert("PerformanceReview", Db.row("organizationId", auth.organizationId(), "employeeId", employeeId, "cycleName", cycle,
                "dueDate", due, "status", "SELF_REVIEW", "createdAt", Db.NOW, "updatedAt", Db.NOW));
        return db.byId("PerformanceReview", id);
    }

    @Transactional
    public Map<String, Object> updateReview(AuthContext auth, String id, JsonNode json) {
        Body in = Body.of(json);
        String status = in.oneOf("status", true, "NOT_STARTED", "SELF_REVIEW", "MANAGER_REVIEW", "COMPLETE");
        String summary = in.opt("summary", 3000);
        Integer rating = in.integer("rating");
        if (rating != null && (rating < 1 || rating > 5)) throw ApiException.badRequest("rating must be an integer between 1 and 5");
        var review = db.one("""
                SELECT v.*, e."managerId" AS "e_managerId" FROM "PerformanceReview" v JOIN "Employee" e ON e."id" = v."employeeId"
                WHERE v."id" = :id AND v."organizationId" = :org
                """, Db.params("id", id, "org", auth.organizationId())).orElseThrow(() -> ApiException.notFound("Review not found"));
        boolean self = review.get("employeeId").equals(auth.employeeId());
        boolean manager = auth.employeeId() != null && auth.employeeId().equals(review.get("e_managerId"));
        boolean hr = isHr(auth);
        if (!self && !manager && !hr) throw ApiException.forbidden("Review is outside your scope");
        String current = String.valueOf(review.get("status"));
        Map<String, String> next = Map.of("NOT_STARTED", "SELF_REVIEW", "SELF_REVIEW", "MANAGER_REVIEW", "MANAGER_REVIEW", "COMPLETE", "COMPLETE", "");
        if (!status.equals(next.get(current))) throw ApiException.conflict("A review cannot move from " + current + " to " + status);
        if (self && !status.equals("MANAGER_REVIEW") && !hr) throw ApiException.forbidden("Employees can only submit their self-review to their manager");
        if (self && !hr && rating != null) throw ApiException.forbidden("Employees cannot record a manager rating");
        if (status.equals("COMPLETE") && !manager && !hr) throw ApiException.forbidden("Only the employee manager or HR can complete this review");
        if (status.equals("COMPLETE") && (rating == null || rating == 0)) throw ApiException.conflict("A rating is required to complete a performance review");
        if (status.equals("COMPLETE")) independent.assertIndependent(auth, (String) review.get("employeeId"), "Completing a performance review");
        boolean complete = status.equals("COMPLETE");
        String selfSummary = self && status.equals("MANAGER_REVIEW") && summary != null && !summary.isEmpty() ? summary.trim() : (String) review.get("selfSummary");
        String managerSummary = complete && summary != null && !summary.isEmpty() ? summary.trim() : (String) review.get("managerSummary");
        Object newRating = complete && rating != null ? rating : review.get("rating");
        db.update("""
                UPDATE "PerformanceReview" SET "status" = CAST(:s AS "ReviewStatus"), "selfSummary" = :ss, "managerSummary" = :ms, "rating" = :r,
                "completedAt" = CASE WHEN :c THEN now() ELSE NULL END, "updatedAt" = now() WHERE "id" = :id
                """, Db.params("s", status, "ss", selfSummary, "ms", managerSummary, "r", newRating, "c", complete, "id", id));
        audit.record(auth.organizationId(), auth.userId(), "PERFORMANCE_REVIEW_UPDATED", "PerformanceReview", id, Map.of("from", current, "status", status));
        return db.byId("PerformanceReview", id);
    }

    public List<Map<String, Object>> courses(AuthContext auth, String scope) {
        boolean selfOnly = "mine".equals(scope);
        String where = selfOnly
                ? " AND (c.\"status\" = 'PUBLISHED' OR EXISTS (SELECT 1 FROM \"CourseEnrollment\" n WHERE n.\"courseId\" = c.\"id\" AND n.\"employeeId\" = :emp))"
                : isHr(auth) ? "" : " AND c.\"status\" = 'PUBLISHED'";
        var p = Db.params("org", auth.organizationId(), "emp", auth.employeeId());
        Map<String, List<Map<String, Object>>> mine = new HashMap<>();
        for (var n : db.rows("SELECT * FROM \"CourseEnrollment\" WHERE \"organizationId\" = :org AND \"employeeId\" = :emp", p)) {
            mine.computeIfAbsent((String) n.get("courseId"), k -> new ArrayList<>()).add(n);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var c : db.rows("SELECT c.* FROM \"Course\" c WHERE c.\"organizationId\" = :org" + where + " ORDER BY c.\"title\" ASC", p)) {
            Map<String, Object> row = new LinkedHashMap<>(c);
            row.put("enrollments", mine.getOrDefault((String) c.get("id"), List.of()));
            out.add(row);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createCourse(AuthContext auth, JsonNode json) {
        ensureHr(auth);
        Body in = Body.of(json);
        String title = in.req("title", 300).trim();
        String description = in.req("description", 2000).trim();
        int minutes = duration(in, true);
        CourseStatus status = in.has("status") && !in.isNull("status") ? in.enumVal("status", CourseStatus.class, true) : CourseStatus.PUBLISHED;
        String id = db.insert("Course", Db.row("organizationId", auth.organizationId(), "title", title, "description", description,
                "durationMinutes", minutes, "status", status, "createdAt", Db.NOW, "updatedAt", Db.NOW));
        return db.byId("Course", id);
    }

    @Transactional
    public Map<String, Object> updateCourse(AuthContext auth, String id, JsonNode json) {
        ensureHr(auth);
        Body in = Body.of(json);
        String title = in.optNonEmpty("title", 300);
        String description = in.optNonEmpty("description", 2000);
        Integer minutes = duration(in, false);
        CourseStatus status = in.enumVal("status", CourseStatus.class, false);
        if (db.count("SELECT count(*) FROM \"Course\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId())) == 0) {
            throw ApiException.notFound("Course not found");
        }
        db.update("""
                UPDATE "Course" SET "title" = COALESCE(:t, "title"), "description" = COALESCE(:d, "description"),
                "durationMinutes" = COALESCE(:m, "durationMinutes"), "status" = COALESCE(CAST(:s AS "CourseStatus"), "status"), "updatedAt" = now() WHERE "id" = :id
                """, Db.params("t", title == null ? null : title.trim(), "d", description == null ? null : description.trim(), "m", minutes,
                "s", status == null ? null : status.name(), "id", id));
        var updated = db.byId("Course", id);
        audit.record(auth.organizationId(), auth.userId(), "COURSE_UPDATED", "Course", id, Map.of("status", String.valueOf(updated.get("status"))));
        return updated;
    }

    @Transactional
    public Map<String, Object> enroll(AuthContext auth, JsonNode json) {
        Body in = Body.of(json);
        String courseId = in.req("courseId", 200);
        String employeeId = in.str("employeeId") == null ? auth.employeeId() : in.str("employeeId");
        if (!employeeId.equals(auth.employeeId()) && !isHr(auth)) throw ApiException.forbidden("Only HR can enroll another employee");
        String org = auth.organizationId();
        var course = db.one("SELECT * FROM \"Course\" WHERE \"id\" = :id AND \"organizationId\" = :org AND \"status\" <> 'ARCHIVED'", Db.params("id", courseId, "org", org));
        if (course.isEmpty() || (employeeId.equals(auth.employeeId()) && !isHr(auth) && !"PUBLISHED".equals(String.valueOf(course.get().get("status"))))) {
            throw ApiException.notFound("Course not found");
        }
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", employeeId, "org", org)) == 0) {
            throw ApiException.notFound("Employee not found");
        }
        db.update("""
                INSERT INTO "CourseEnrollment" ("id","organizationId","courseId","employeeId","status","progress","enrolledAt","updatedAt")
                VALUES (:id,:org,:c,:e,'ENROLLED',0,now(),now()) ON CONFLICT ("organizationId","courseId","employeeId") DO NOTHING
                """, Db.params("id", com.citisphere.core.common.Ids.newId(), "org", org, "c", courseId, "e", employeeId));
        return db.one("SELECT * FROM \"CourseEnrollment\" WHERE \"organizationId\" = :org AND \"courseId\" = :c AND \"employeeId\" = :e",
                Db.params("org", org, "c", courseId, "e", employeeId)).orElseThrow();
    }

    @Transactional
    public Map<String, Object> updateEnrollment(AuthContext auth, String id, JsonNode json) {
        int progress = progress(Body.of(json));
        var enrollment = db.one("SELECT * FROM \"CourseEnrollment\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Enrollment not found"));
        if (!enrollment.get("employeeId").equals(auth.employeeId()) && !isHr(auth)) throw ApiException.forbidden("Enrollment is outside your scope");
        db.update("""
                UPDATE "CourseEnrollment" SET "progress" = :p, "status" = CAST(:s AS "EnrollmentStatus"),
                "completedAt" = CASE WHEN :done THEN now() ELSE NULL END, "updatedAt" = now() WHERE "id" = :id
                """, Db.params("p", progress, "s", progress == 100 ? "COMPLETE" : progress > 0 ? "IN_PROGRESS" : "ENROLLED", "done", progress == 100, "id", id));
        return db.byId("CourseEnrollment", id);
    }
}
