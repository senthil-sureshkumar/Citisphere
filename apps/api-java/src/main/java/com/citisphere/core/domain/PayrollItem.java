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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "PayrollItem")
public class PayrollItem extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "payrollRunId", nullable = false)
    private String payrollRunId;

    @Column(name = "employeeId", nullable = false)
    private String employeeId;

    @Column(name = "basePay", nullable = false)
    private BigDecimal basePay;

    @Column(name = "allowances", nullable = false)
    private BigDecimal allowances = new BigDecimal("0");

    @Column(name = "deductions", nullable = false)
    private BigDecimal deductions = new BigDecimal("0");

    @Column(name = "hra", nullable = false)
    private BigDecimal hra = new BigDecimal("0");

    @Column(name = "specialAllowance", nullable = false)
    private BigDecimal specialAllowance = new BigDecimal("0");

    @Column(name = "bonus", nullable = false)
    private BigDecimal bonus = new BigDecimal("0");

    @Column(name = "lossOfPay", nullable = false)
    private BigDecimal lossOfPay = new BigDecimal("0");

    @Column(name = "providentFund", nullable = false)
    private BigDecimal providentFund = new BigDecimal("0");

    @Column(name = "esic", nullable = false)
    private BigDecimal esic = new BigDecimal("0");

    @Column(name = "professionalTax", nullable = false)
    private BigDecimal professionalTax = new BigDecimal("0");

    @Column(name = "tds", nullable = false)
    private BigDecimal tds = new BigDecimal("0");

    @Column(name = "netPay", nullable = false)
    private BigDecimal netPay;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private PayrollItemStatus status = PayrollItemStatus.PENDING;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public PayrollItem() {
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
    public String getPayrollRunId() { return payrollRunId; }
    public void setPayrollRunId(String value) { this.payrollRunId = value; }
    public String getEmployeeId() { return employeeId; }
    public void setEmployeeId(String value) { this.employeeId = value; }
    public BigDecimal getBasePay() { return basePay; }
    public void setBasePay(BigDecimal value) { this.basePay = value; }
    public BigDecimal getAllowances() { return allowances; }
    public void setAllowances(BigDecimal value) { this.allowances = value; }
    public BigDecimal getDeductions() { return deductions; }
    public void setDeductions(BigDecimal value) { this.deductions = value; }
    public BigDecimal getHra() { return hra; }
    public void setHra(BigDecimal value) { this.hra = value; }
    public BigDecimal getSpecialAllowance() { return specialAllowance; }
    public void setSpecialAllowance(BigDecimal value) { this.specialAllowance = value; }
    public BigDecimal getBonus() { return bonus; }
    public void setBonus(BigDecimal value) { this.bonus = value; }
    public BigDecimal getLossOfPay() { return lossOfPay; }
    public void setLossOfPay(BigDecimal value) { this.lossOfPay = value; }
    public BigDecimal getProvidentFund() { return providentFund; }
    public void setProvidentFund(BigDecimal value) { this.providentFund = value; }
    public BigDecimal getEsic() { return esic; }
    public void setEsic(BigDecimal value) { this.esic = value; }
    public BigDecimal getProfessionalTax() { return professionalTax; }
    public void setProfessionalTax(BigDecimal value) { this.professionalTax = value; }
    public BigDecimal getTds() { return tds; }
    public void setTds(BigDecimal value) { this.tds = value; }
    public BigDecimal getNetPay() { return netPay; }
    public void setNetPay(BigDecimal value) { this.netPay = value; }
    public PayrollItemStatus getStatus() { return status; }
    public void setStatus(PayrollItemStatus value) { this.status = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
