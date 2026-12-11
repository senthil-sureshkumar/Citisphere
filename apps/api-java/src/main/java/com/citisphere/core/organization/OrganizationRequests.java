package com.citisphere.core.organization;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class OrganizationRequests {

    private OrganizationRequests() {
    }

    public record UpdateSettings(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 80) String timezone,
            @NotBlank @Pattern(regexp = "^[a-z]{2}(?:-[A-Z]{2})?$") String locale,
            @NotBlank @Pattern(regexp = "^[A-Z]{3}$") String currency,
            @NotBlank @Pattern(regexp = "^#[0-9A-Fa-f]{6}$") String primaryColor,
            @Size(max = 160) String legalName,
            @Size(max = 80) String registeredState,
            @Pattern(regexp = "^[A-Z0-9]{21}$") String corporateIdentityNumber,
            @Pattern(regexp = "^[A-Z]{5}[0-9]{4}[A-Z]$") String panNumber,
            @Pattern(regexp = "^[A-Z]{4}[0-9]{5}[A-Z]$") String tanNumber,
            @Size(max = 40) String providentFundCode,
            @Size(max = 40) String esicEmployerCode) {
    }

    public record CreateDepartment(
            @NotBlank @Pattern(regexp = "^[A-Z0-9_-]{2,20}$") String code,
            @NotBlank @Size(max = 100) String name) {
    }

    public record UpdateDepartment(@NotBlank @Size(max = 100) String name) {
    }

    public record CreateLocation(
            @NotBlank @Pattern(regexp = "^[A-Z0-9_-]{2,20}$") String code,
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 100) String country) {
    }

    public record UpdateLocation(
            @Size(min = 1, max = 100) String name,
            @Size(min = 1, max = 100) String city,
            @Size(min = 1, max = 100) String country,
            Boolean active) {
    }

    public record CreateTeam(
            @NotBlank @Pattern(regexp = "^[A-Z0-9_-]{2,20}$") String code,
            @NotBlank @Size(max = 100) String name,
            @NotBlank String departmentId) {
    }

    public record UpdateTeam(
            @Size(min = 1, max = 100) String name,
            @Size(min = 1) String departmentId,
            Boolean active) {
    }
}
