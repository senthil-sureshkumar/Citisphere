package com.citisphere.core.domain;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import org.hibernate.annotations.Filter;
import org.hibernate.annotations.FilterDef;
import org.hibernate.annotations.ParamDef;

/**
 * Base for every row that belongs to one organisation. The tenant filter is switched on per request by
 * {@code TenantFilterAspect}; it does not apply to findById, so use findByIdAndOrganizationId there.
 */
@MappedSuperclass
@FilterDef(name = TenantScoped.FILTER, parameters = @ParamDef(name = "tenantId", type = String.class))
@Filter(name = TenantScoped.FILTER, condition = "\"organizationId\" = :tenantId")
public abstract class TenantScoped {

    public static final String FILTER = "tenantFilter";

    @Column(name = "organizationId", nullable = false)
    private String organizationId;

    public String getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(String organizationId) {
        this.organizationId = organizationId;
    }
}
