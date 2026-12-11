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
import java.time.LocalDate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Generated from apps/api/prisma/schema.prisma by tools/generate_entities.py. Do not edit. */
@Entity
@Table(name = "Employee")
public class Employee extends TenantScoped {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "userId", nullable = true)
    private String userId;

    @Column(name = "employeeNumber", nullable = false)
    private String employeeNumber;

    @Column(name = "firstName", nullable = false)
    private String firstName;

    @Column(name = "lastName", nullable = false)
    private String lastName;

    @Column(name = "workEmail", nullable = false)
    private String workEmail;

    @Column(name = "jobTitle", nullable = false)
    private String jobTitle;

    @Column(name = "departmentId", nullable = true)
    private String departmentId;

    @Column(name = "managerId", nullable = true)
    private String managerId;

    @Column(name = "locationId", nullable = true)
    private String locationId;

    @Column(name = "teamId", nullable = true)
    private String teamId;

    @Column(name = "shiftId", nullable = true)
    private String shiftId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "status", nullable = false)
    private EmployeeStatus status = EmployeeStatus.ACTIVE;

    @Column(name = "joinedAt", nullable = false)
    private Instant joinedAt;

    @Column(name = "dateOfBirth", nullable = true)
    private LocalDate dateOfBirth;

    @Column(name = "personalEmail", nullable = true)
    private String personalEmail;

    @Column(name = "phone", nullable = true)
    private String phone;

    @Column(name = "addressLine", nullable = true)
    private String addressLine;

    @Column(name = "city", nullable = true)
    private String city;

    @Column(name = "emergencyContactName", nullable = true)
    private String emergencyContactName;

    @Column(name = "emergencyContactPhone", nullable = true)
    private String emergencyContactPhone;

    @Column(name = "employmentType", nullable = false)
    private String employmentType = "PERMANENT";

    @Column(name = "probationEndDate", nullable = true)
    private LocalDate probationEndDate;

    @Column(name = "panNumber", nullable = true)
    private String panNumber;

    @Column(name = "uanNumber", nullable = true)
    private String uanNumber;

    @Column(name = "esicNumber", nullable = true)
    private String esicNumber;

    @Column(name = "taxRegime", nullable = false)
    private String taxRegime = "NEW";

    @Column(name = "bankAccountLast4", nullable = true)
    private String bankAccountLast4;

    @Column(name = "bankIfsc", nullable = true)
    private String bankIfsc;

    @Column(name = "createdAt", nullable = false)
    private Instant createdAt;

    @Column(name = "updatedAt", nullable = false)
    private Instant updatedAt;

    public Employee() {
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
    public String getUserId() { return userId; }
    public void setUserId(String value) { this.userId = value; }
    public String getEmployeeNumber() { return employeeNumber; }
    public void setEmployeeNumber(String value) { this.employeeNumber = value; }
    public String getFirstName() { return firstName; }
    public void setFirstName(String value) { this.firstName = value; }
    public String getLastName() { return lastName; }
    public void setLastName(String value) { this.lastName = value; }
    public String getWorkEmail() { return workEmail; }
    public void setWorkEmail(String value) { this.workEmail = value; }
    public String getJobTitle() { return jobTitle; }
    public void setJobTitle(String value) { this.jobTitle = value; }
    public String getDepartmentId() { return departmentId; }
    public void setDepartmentId(String value) { this.departmentId = value; }
    public String getManagerId() { return managerId; }
    public void setManagerId(String value) { this.managerId = value; }
    public String getLocationId() { return locationId; }
    public void setLocationId(String value) { this.locationId = value; }
    public String getTeamId() { return teamId; }
    public void setTeamId(String value) { this.teamId = value; }
    public String getShiftId() { return shiftId; }
    public void setShiftId(String value) { this.shiftId = value; }
    public EmployeeStatus getStatus() { return status; }
    public void setStatus(EmployeeStatus value) { this.status = value; }
    public Instant getJoinedAt() { return joinedAt; }
    public void setJoinedAt(Instant value) { this.joinedAt = value; }
    public LocalDate getDateOfBirth() { return dateOfBirth; }
    public void setDateOfBirth(LocalDate value) { this.dateOfBirth = value; }
    public String getPersonalEmail() { return personalEmail; }
    public void setPersonalEmail(String value) { this.personalEmail = value; }
    public String getPhone() { return phone; }
    public void setPhone(String value) { this.phone = value; }
    public String getAddressLine() { return addressLine; }
    public void setAddressLine(String value) { this.addressLine = value; }
    public String getCity() { return city; }
    public void setCity(String value) { this.city = value; }
    public String getEmergencyContactName() { return emergencyContactName; }
    public void setEmergencyContactName(String value) { this.emergencyContactName = value; }
    public String getEmergencyContactPhone() { return emergencyContactPhone; }
    public void setEmergencyContactPhone(String value) { this.emergencyContactPhone = value; }
    public String getEmploymentType() { return employmentType; }
    public void setEmploymentType(String value) { this.employmentType = value; }
    public LocalDate getProbationEndDate() { return probationEndDate; }
    public void setProbationEndDate(LocalDate value) { this.probationEndDate = value; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String value) { this.panNumber = value; }
    public String getUanNumber() { return uanNumber; }
    public void setUanNumber(String value) { this.uanNumber = value; }
    public String getEsicNumber() { return esicNumber; }
    public void setEsicNumber(String value) { this.esicNumber = value; }
    public String getTaxRegime() { return taxRegime; }
    public void setTaxRegime(String value) { this.taxRegime = value; }
    public String getBankAccountLast4() { return bankAccountLast4; }
    public void setBankAccountLast4(String value) { this.bankAccountLast4 = value; }
    public String getBankIfsc() { return bankIfsc; }
    public void setBankIfsc(String value) { this.bankIfsc = value; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant value) { this.createdAt = value; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant value) { this.updatedAt = value; }
}
