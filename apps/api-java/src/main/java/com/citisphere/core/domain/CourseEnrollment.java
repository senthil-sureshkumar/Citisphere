package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "CourseEnrollment")
public class CourseEnrollment extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "courseId", nullable = false)
    private String courseId;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private EnrollmentStatus status = EnrollmentStatus.ENROLLED;

    @Column(name = "progress", nullable = false)
    private int progress = 0;

    @Column(name = "enrolledAt", nullable = false)
    private Instant enrolledAt;

    @Column(name = "completedAt", nullable = true)
    private Instant completedAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public CourseEnrollment() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (enrolledAt == null) enrolledAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getCourseId() { return courseId; }
    public void setCourseId(String value) { this.courseId = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public EnrollmentStatus getStatus() { return status; }
    public void setStatus(EnrollmentStatus value) { this.status = value; }
    public int getProgress() { return progress; }
    public void setProgress(int value) { this.progress = value; }
    public Instant getEnrolledAt() { return enrolledAt; }
    public void setEnrolledAt(Instant value) { this.enrolledAt = value; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant value) { this.completedAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
