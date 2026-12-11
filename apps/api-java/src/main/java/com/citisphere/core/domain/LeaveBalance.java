package com.citisphere.core.domain;

import com.citisphere.core.common.Ids;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "LeaveBalance")
public class LeaveBalance extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "policyId", nullable = false)
    private String policyId;

    @Column(name = "year", nullable = false)
    private int year;

    @Column(name = "entitled", nullable = false)
    private BigDecimal entitled;

    @Column(name = "used", nullable = false)
    private BigDecimal used = new BigDecimal("0");

    @Column(name = "pending", nullable = false)
    private BigDecimal pending = new BigDecimal("0");

    public LeaveBalance() {
    }

    @PrePersist
    void prePersist() {
        if (id == null) id = Ids.newId();
    }

    public String getId() { return id; }
    public void setId(String value) { this.id = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public String getPolicyId() { return policyId; }
    public void setPolicyId(String value) { this.policyId = value; }
    public int getYear() { return year; }
    public void setYear(int value) { this.year = value; }
    public BigDecimal getEntitled() { return entitled; }
    public void setEntitled(BigDecimal value) { this.entitled = value; }
    public BigDecimal getUsed() { return used; }
    public void setUsed(BigDecimal value) { this.used = value; }
    public BigDecimal getPending() { return pending; }
    public void setPending(BigDecimal value) { this.pending = value; }
}
