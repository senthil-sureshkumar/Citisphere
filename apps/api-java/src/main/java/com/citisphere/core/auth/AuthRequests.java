package com.citisphere.core.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request bodies for the auth routes; the length limits are the API contract. */
public final class AuthRequests {

    private AuthRequests() {
    }

    public record Login(@NotBlank String organizationSlug, @Email @NotBlank String email,
            @NotBlank @Size(min = 10) String password) {
    }

    public record VerifyCode(@Size(min = 32, max = 200) String challengeToken,
            @Pattern(regexp = "^\\d{6}$") String code) {
    }

    public record ResendCode(@Size(min = 32, max = 200) String challengeToken) {
    }

    public record Activate(@Size(min = 32, max = 200) String token, @Size(min = 12) String password) {
    }

    public record ForgotPassword(@NotBlank String organizationSlug, @Email @NotBlank String email) {
    }

    public record ResetPassword(@Size(min = 32, max = 200) String token, @Size(min = 12) String password) {
    }

    public record ChangePassword(@Size(min = 10) String currentPassword, @Size(min = 12) String newPassword) {
    }

    public record MfaPreference(@NotNull Boolean enabled, @Size(min = 10) String currentPassword) {
    }
}
