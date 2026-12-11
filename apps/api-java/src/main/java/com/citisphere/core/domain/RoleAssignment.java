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
@Table(name = "RoleAssignment")
public class RoleAssignment extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "userId", nullable = false)
    private String userId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "role", nullable = false)
    private RoleCode role;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "scope", nullable = false)
    private ScopeType scope;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    public RoleAssignment() {
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (id == null) id = Ids.newId();
        if (createdAt == null) createdAt = now;
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getUserId() { return userId; }
    public void setUserId(String value) { this.userId = value; }
    public RoleCode getRole() { return role; }
    public void setRole(RoleCode value) { this.role = value; }
    public ScopeType getScope() { return scope; }
    public void setScope(ScopeType value) { this.scope = value; }
    public String getDepartmentId() { return departmentId; }
    public void setDepartmentId(String value) { this.departmentId = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
}
