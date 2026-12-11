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
@Table(name = "Organization")
public class Organization {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "slug", nullable = false)
    private String slug;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private OrganizationStatus status = OrganizationStatus.ACTIVE;

    @Column(name = "timezone", nullable = false)
    private String timezone = "Asia/Kolkata";

    @Column(name = "locale", nullable = false)
    private String locale = "en-IN";

    @Column(name = "currency", nullable = false)
    private String currency = "INR";

    @Column(name = "primaryColor", nullable = false)
    private String primaryColor = "#568E68";

    @Column(name = "legalName", nullable = true)
    private String legalName;

    @Column(name = "registeredState", nullable = true)
    private String registeredState;

    @Column(name = "corporateIdentityNumber", nullable = true)
    private String corporateIdentityNumber;

    @Column(name = "panNumber", nullable = true)
    private String panNumber;

    @Column(name = "tanNumber", nullable = true)
    private String tanNumber;

    @Column(name = "providentFundCode", nullable = true)
    private String providentFundCode;

    @Column(name = "esicEmployerCode", nullable = true)
    private String esicEmployerCode;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    @Column(name = "deletionRequestedAt", nullable = true)
    private Instant deletionRequestedAt;

    @Column(name = "deletionRequestedBy", nullable = true)
    private String deletionRequestedBy;

    @Column(name = "deletionReason", nullable = true)
    private String deletionReason;

    @Column(name = "purgeAfter", nullable = true)
    private Instant purgeAfter;

    public Organization() {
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
    public String getName() { return name; }
    public void setName(String value) { this.name = value; }
    public String getSlug() { return slug; }
    public void setSlug(String value) { this.slug = value; }
    public OrganizationStatus getStatus() { return status; }
    public void setStatus(OrganizationStatus value) { this.status = value; }
    public String getTimezone() { return timezone; }
    public void setTimezone(String value) { this.timezone = value; }
    public String getLocale() { return locale; }
    public void setLocale(String value) { this.locale = value; }
    public String getCurrency() { return currency; }
    public void setCurrency(String value) { this.currency = value; }
    public String getPrimaryColor() { return primaryColor; }
    public void setPrimaryColor(String value) { this.primaryColor = value; }
    public String getLegalName() { return legalName; }
    public void setLegalName(String value) { this.legalName = value; }
    public String getRegisteredState() { return registeredState; }
    public void setRegisteredState(String value) { this.registeredState = value; }
    public String getCorporateIdentityNumber() { return corporateIdentityNumber; }
    public void setCorporateIdentityNumber(String value) { this.corporateIdentityNumber = value; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String value) { this.panNumber = value; }
    public String getTanNumber() { return tanNumber; }
    public void setTanNumber(String value) { this.tanNumber = value; }
    public String getProvidentFundCode() { return providentFundCode; }
    public void setProvidentFundCode(String value) { this.providentFundCode = value; }
    public String getEsicEmployerCode() { return esicEmployerCode; }
    public void setEsicEmployerCode(String value) { this.esicEmployerCode = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
    public Instant getDeletionRequestedAt() { return deletionRequestedAt; }
    public void setDeletionRequestedAt(Instant value) { this.deletionRequestedAt = value; }
    public String getDeletionRequestedBy() { return deletionRequestedBy; }
    public void setDeletionRequestedBy(String value) { this.deletionRequestedBy = value; }
    public String getDeletionReason() { return deletionReason; }
    public void setDeletionReason(String value) { this.deletionReason = value; }
    public Instant getPurgeAfter() { return purgeAfter; }
    public void setPurgeAfter(Instant value) { this.purgeAfter = value; }
}
