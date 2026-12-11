package com.citisphere.core.auth;

import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.citisphere.core.security.SessionProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService auth;
    private final AccountService accounts;
    private final SessionProperties properties;

    public AuthController(AuthService auth, AccountService accounts, SessionProperties properties) {
        this.auth = auth;
        this.accounts = accounts;
        this.properties = properties;
    }

    @PostMapping("/login")
    public Object login(@Valid @RequestBody AuthRequests.Login request, HttpServletRequest http,
            HttpServletResponse response) {
        Object result = auth.login(request, client(http));
        if (result instanceof AuthResults.SignedIn signedIn) {
            setSessionCookie(response, signedIn);
            return signedInBody(signedIn, true);
        }
        return result;
    }

    @PostMapping("/login/verify")
    public Map<String, Object> verify(@Valid @RequestBody AuthRequests.VerifyCode request, HttpServletRequest http,
            HttpServletResponse response) {
        AuthResults.SignedIn signedIn = auth.verifyMfa(request, client(http));
        setSessionCookie(response, signedIn);
        return signedInBody(signedIn, false);
    }

    @PostMapping("/login/resend")
    public AuthResults.MfaChallenge resend(@Valid @RequestBody AuthRequests.ResendCode request) {
        return auth.resendLoginCode(request);
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        return Map.of("user", CurrentUser.require());
    }

    @GetMapping("/sessions")
    public List<AuthResults.SessionView> sessions() {
        AuthContext me = CurrentUser.require();
        return auth.sessions(me.userId(), me.sessionId());
    }

    @PostMapping("/sessions/{id}/revoke")
    public Map<String, Object> revoke(@PathVariable String id) {
        return auth.revokeSession(CurrentUser.require().userId(), id);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(HttpServletResponse response) {
        auth.logout(CurrentUser.require().sessionId());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString());
        return Map.of("message", "Logged out");
    }

    // ---------------------------------------------------------------- invitations and password reset

    @GetMapping("/invitations/{token}")
    public Map<String, Object> invitation(@PathVariable String token) {
        return accounts.invitation(token);
    }

    @PostMapping("/activate")
    public Map<String, Object> activate(@Valid @RequestBody AuthRequests.Activate request) {
        return accounts.activate(request);
    }

    @PostMapping("/forgot-password")
    public Map<String, Object> forgotPassword(@Valid @RequestBody AuthRequests.ForgotPassword request) {
        return accounts.forgotPassword(request);
    }

    @PostMapping({"/reset-password", "/password-reset/complete"})
    public Map<String, Object> resetPassword(@Valid @RequestBody AuthRequests.ResetPassword request) {
        return accounts.resetPassword(request);
    }

    @PostMapping("/password-reset/request")
    public Map<String, Object> requestPasswordReset(@Valid @RequestBody AuthRequests.ForgotPassword request) {
        return accounts.requestPasswordResetCode(request);
    }

    @PostMapping("/password-reset/resend")
    public Map<String, Object> resendPasswordReset(@Valid @RequestBody AuthRequests.ResendCode request) {
        return accounts.resendPasswordResetCode(request);
    }

    @PostMapping("/password-reset/verify")
    public Map<String, Object> verifyPasswordReset(@Valid @RequestBody AuthRequests.VerifyCode request) {
        return accounts.verifyPasswordResetCode(request);
    }

    // ---------------------------------------------------------------- signed-in account settings

    @PostMapping("/change-password")
    public Map<String, Object> changePassword(@Valid @RequestBody AuthRequests.ChangePassword request) {
        AuthContext me = CurrentUser.require();
        return accounts.changePassword(me.userId(), me.organizationId(), me.sessionId(), request);
    }

    @GetMapping("/mfa")
    public Map<String, Object> mfaStatus() {
        return accounts.mfaStatus(CurrentUser.require().userId());
    }

    @PostMapping("/mfa")
    public Map<String, Object> setMfa(@Valid @RequestBody AuthRequests.MfaPreference request) {
        AuthContext me = CurrentUser.require();
        return accounts.setMfa(me.userId(), me.organizationId(), request);
    }

    @PostMapping("/email-verification/request")
    public Map<String, Object> requestEmailVerification() {
        AuthContext me = CurrentUser.require();
        return accounts.requestEmailVerification(me.userId(), me.organizationId());
    }

    @PostMapping("/email-verification/resend")
    public Map<String, Object> resendEmailVerification(@Valid @RequestBody AuthRequests.ResendCode request) {
        AuthContext me = CurrentUser.require();
        return accounts.resendEmailVerification(me.userId(), me.organizationId(), request);
    }

    @PostMapping("/email-verification/verify")
    public Map<String, Object> verifyEmail(@Valid @RequestBody AuthRequests.VerifyCode request) {
        AuthContext me = CurrentUser.require();
        return accounts.verifyEmail(me.userId(), me.organizationId(), request);
    }

    // ---------------------------------------------------------------- helpers

    private static Map<String, Object> signedInBody(AuthResults.SignedIn signedIn, boolean withMfaFlag) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("user", signedIn.user());
        if (withMfaFlag) {
            body.put("mfaRequired", false);
        }
        return body;
    }

    private void setSessionCookie(HttpServletResponse response, AuthResults.SignedIn signedIn) {
        Duration maxAge = Duration.between(Instant.now(), signedIn.expiresAt());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(signedIn.token(), maxAge).toString());
    }

    private ResponseCookie cookie(String value, Duration maxAge) {
        return ResponseCookie.from(properties.cookieName(), value)
                .httpOnly(true)
                .secure(properties.secureCookie())
                .sameSite("Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
    }

    private static AuthService.ClientInfo client(HttpServletRequest request) {
        return new AuthService.ClientInfo(request.getRemoteAddr(), request.getHeader("User-Agent"));
    }
}
