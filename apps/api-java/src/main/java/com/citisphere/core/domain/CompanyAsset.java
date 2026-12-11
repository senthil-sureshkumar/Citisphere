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
@Table(name = "CompanyAsset")
public class CompanyAsset extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = true)
    private String employeeId;

    @Column(name = "assetTag", nullable = false)
    private String assetTag;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "category", nullable = false)
    private String category;

    @Column(name = "serialNumber", nullable = true)
    private String serialNumber;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private AssetStatus status = AssetStatus.AVAILABLE;

    @Column(name = "assignedAt", nullable = true)
    private Instant assignedAt;

    @Column(name = "returnedAt", nullable = true)
    private Instant returnedAt;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public CompanyAsset() {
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
    public String getAssetTag() { return assetTag; }
    public void setAssetTag(String value) { this.assetTag = value; }
    public String getName() { return name; }
    public void setName(String value) { this.name = value; }
    public String getCategory() { return category; }
    public void setCategory(String value) { this.category = value; }
    public String getSerialNumber() { return serialNumber; }
    public void setSerialNumber(String value) { this.serialNumber = value; }
    public AssetStatus getStatus() { return status; }
    public void setStatus(AssetStatus value) { this.status = value; }
    public Instant getAssignedAt() { return assignedAt; }
    public void setAssignedAt(Instant value) { this.assignedAt = value; }
    public Instant getReturnedAt() { return returnedAt; }
    public void setReturnedAt(Instant value) { this.returnedAt = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
