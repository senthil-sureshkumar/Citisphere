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
@Table(name = "EmployeeDocument")
public class EmployeeDocument extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "category", nullable = false)
    private DocumentCategory category;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "fileName", nullable = false)
    private String fileName;

    @Column(name = "storageKey", nullable = false)
    private String storageKey;

    @Column(name = "contentType", nullable = false)
    private String contentType;

    @Column(name = "sizeBytes", nullable = false)
    private int sizeBytes;

    @Column(name = "uploadedByUserId", nullable = true)
    private String uploadedByUserId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public EmployeeDocument() {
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
    public DocumentCategory getCategory() { return category; }
    public void setCategory(DocumentCategory value) { this.category = value; }
    public String getTitle() { return title; }
    public void setTitle(String value) { this.title = value; }
    public String getFileName() { return fileName; }
    public void setFileName(String value) { this.fileName = value; }
    public String getStorageKey() { return storageKey; }
    public void setStorageKey(String value) { this.storageKey = value; }
    public String getContentType() { return contentType; }
    public void setContentType(String value) { this.contentType = value; }
    public int getSizeBytes() { return sizeBytes; }
    public void setSizeBytes(int value) { this.sizeBytes = value; }
    public String getUploadedByUserId() { return uploadedByUserId; }
    public void setUploadedByUserId(String value) { this.uploadedByUserId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
