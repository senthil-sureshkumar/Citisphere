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
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "AttendanceEntry")
public class AttendanceEntry extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "workDate", nullable = false)
    private LocalDate workDate;

    @Column(name = "checkInAt", nullable = false)
    private Instant checkInAt;

    @Column(name = "checkOutAt", nullable = true)
    private Instant checkOutAt;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private AttendanceStatus status = AttendanceStatus.CHECKED_IN;

    @Column(name = "note", nullable = true)
    private String note;

    @Column(name = "checkInLatitude", nullable = true)
    private BigDecimal checkInLatitude;

    @Column(name = "checkInLongitude", nullable = true)
    private BigDecimal checkInLongitude;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public AttendanceEntry() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void preUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public LocalDate getWorkDate() { return workDate; }
    public void setWorkDate(LocalDate value) { this.workDate = value; }
    public Instant getCheckInAt() { return checkInAt; }
    public void setCheckInAt(Instant value) { this.checkInAt = value; }
    public Instant getCheckOutAt() { return checkOutAt; }
    public void setCheckOutAt(Instant value) { this.checkOutAt = value; }
    public AttendanceStatus getStatus() { return status; }
    public void setStatus(AttendanceStatus value) { this.status = value; }
    public String getNote() { return note; }
    public void setNote(String value) { this.note = value; }
    public BigDecimal getCheckInLatitude() { return checkInLatitude; }
    public void setCheckInLatitude(BigDecimal value) { this.checkInLatitude = value; }
    public BigDecimal getCheckInLongitude() { return checkInLongitude; }
    public void setCheckInLongitude(BigDecimal value) { this.checkInLongitude = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
