package com.citisphere.core.emaildelivery;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Set;

/** One plain-text and one HTML body per outbox template. */
public final class EmailRenderer {

    public record Rendered(String text, String html) {
    }

    public static final Set<String> SENSITIVE_TEMPLATES = Set.of("EMPLOYEE_ACTIVATION", "PASSWORD_RESET", "LOGIN_VERIFICATION", "EMAIL_VERIFICATION", "PASSWORD_RESET_OTP");

    private static final String BUTTON = "display:inline-block;padding:13px 20px;border-radius:12px;background:#647fd2;color:#fff;text-decoration:none;font-weight:700";
    private static final String CODE = "font-size:32px;letter-spacing:.25em;font-weight:800;padding:18px 20px;background:#f2f5f2;border-radius:12px;text-align:center";
    private static final String MUTED = "color:#6e7772;font-size:13px";
    private static final String EYEBROW = "color:#647fd2;font-weight:700;letter-spacing:.08em";

    private EmailRenderer() {
    }

    static String escape(String value) {
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
    }

    private static String str(JsonNode payload, String key, String fallback) {
        JsonNode v = payload == null ? null : payload.get(key);
        return v == null || v.isNull() ? fallback : v.asText();
    }

    private static String html(JsonNode payload, String key, String fallback) {
        return escape(str(payload, key, fallback));
    }

    private static String shell(String font, String body) {
        return "<div style=\"font-family:" + font + ";max-width:560px;margin:auto;padding:32px;color:#202420\">" + body + "</div>";
    }

    private static String securityShell(String heading, String body) {
        return shell("Arial,sans-serif", "<p style=\"" + EYEBROW + "\">CITISPHERE SECURITY</p><h1 style=\"font-size:28px\">" + heading + "</h1>" + body);
    }

    public static Rendered render(String template, JsonNode p) {
        String first = str(p, "firstName", "");
        String firstHtml = escape(first);
        switch (template) {
            case "EMPLOYEE_ACTIVATION": {
                String url = str(p, "activationUrl", "");
                String hours = str(p, "expiresInHours", "72");
                return new Rendered(
                        "Hello " + first + ", activate your CitiSphere account: " + url + ". This link expires in " + hours + " hours.",
                        shell("Inter,Arial,sans-serif", "<h1 style=\"font-size:30px\">Welcome to CitiSphere</h1><p>Hello " + firstHtml + ",</p><p>Your " + html(p, "organizationName", "company")
                                + " workspace is ready. Create your password using the secure, single-use link below.</p><p><a href=\"" + escape(url) + "\" style=\"" + BUTTON + "\">Activate account</a></p><p style=\""
                                + MUTED + "\">The link expires in " + escape(hours) + " hours. If you were not expecting this invitation, contact your People Operations team.</p>"));
            }
            case "PASSWORD_RESET": {
                String url = str(p, "resetUrl", "");
                String minutes = str(p, "expiresInMinutes", "30");
                return new Rendered(
                        "Hello " + first + ", reset your CitiSphere password: " + url + ". This link expires in " + minutes + " minutes.",
                        shell("Inter,Arial,sans-serif", "<h1 style=\"font-size:30px\">Reset your password</h1><p>Hello " + firstHtml + ",</p><p>We received a password reset request for your " + html(p, "organizationName", "")
                                + " CitiSphere account.</p><p><a href=\"" + escape(url) + "\" style=\"" + BUTTON + "\">Create new password</a></p><p style=\"" + MUTED + "\">This link expires in " + escape(minutes)
                                + " minutes and can be used once. Ignore this message if you did not request it.</p>"));
            }
            case "LOGIN_VERIFICATION":
                return code(p, first, firstHtml, "your CitiSphere verification code is ", "Confirm your sign-in",
                        "Use this one-time code to finish signing in to " + html(p, "organizationName", "your company") + ".", "Never share it with anyone.");
            case "EMAIL_VERIFICATION":
                return code(p, first, firstHtml, "your CitiSphere email verification code is ", "Verify your email",
                        "Use this one-time code to verify your email for " + html(p, "organizationName", "your company") + ".", "Never share it with anyone.");
            case "PASSWORD_RESET_OTP":
                return code(p, first, firstHtml, "your CitiSphere password reset code is ", "Reset your password",
                        "Use this one-time code to continue resetting your " + html(p, "organizationName", "") + " CitiSphere password.", "Ignore this message if you did not request it.");
            case "SECURITY_NOTICE": {
                String action = str(p, "action", "Your CitiSphere security settings changed.");
                return new Rendered("Hello " + first + ", " + action,
                        securityShell("Security setting changed", "<p>Hello " + firstHtml + ",</p><p>" + escape(str(p, "action", "")) + "</p><p style=\"" + MUTED
                                + "\">If you did not make this change, reset your password and contact your People Operations team immediately.</p>"));
            }
            default:
                throw new IllegalArgumentException("Unsupported email template: " + template);
        }
    }

    private static Rendered code(JsonNode p, String first, String firstHtml, String lead, String heading, String intro, String closing) {
        String minutes = str(p, "expiresInMinutes", "10");
        String code = str(p, "code", "");
        return new Rendered("Hello " + first + ", " + lead + code + ". It expires in " + minutes + " minutes.",
                securityShell(heading, "<p>Hello " + firstHtml + ",</p><p>" + intro + "</p><p style=\"" + CODE + "\">" + escape(str(p, "code", "")) + "</p><p style=\"" + MUTED
                        + "\">The code expires in " + escape(minutes) + " minutes. " + closing + "</p>"));
    }
}
