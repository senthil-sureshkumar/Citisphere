package com.citisphere.core.emaildelivery;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class EmailRendererTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static com.fasterxml.jackson.databind.JsonNode payload(String json) throws Exception {
        return MAPPER.readTree(json);
    }

    @Test
    void rendersActivationWithLinkAndExpiry() throws Exception {
        var r = EmailRenderer.render("EMPLOYEE_ACTIVATION", payload("{\"firstName\":\"Asha\",\"activationUrl\":\"https://x.test/a?t=1&u=2\",\"expiresInHours\":48,\"organizationName\":\"Harborline\"}"));
        assertTrue(r.text().contains("Hello Asha"));
        assertTrue(r.text().contains("https://x.test/a?t=1&u=2"));
        assertTrue(r.text().contains("48 hours"));
        assertTrue(r.html().contains("https://x.test/a?t=1&amp;u=2"));
        assertTrue(r.html().contains("Harborline"));
    }

    @Test
    void escapesUntrustedValuesInHtmlButNotInText() throws Exception {
        var r = EmailRenderer.render("SECURITY_NOTICE", payload("{\"firstName\":\"<b>Eve</b>\",\"action\":\"Password <changed>\"}"));
        assertFalse(r.html().contains("<b>Eve</b>"));
        assertTrue(r.html().contains("&lt;b&gt;Eve&lt;/b&gt;"));
        assertTrue(r.text().contains("Password <changed>"));
    }

    @Test
    void rendersOneTimeCodesWithDefaults() throws Exception {
        for (String template : new String[] {"LOGIN_VERIFICATION", "EMAIL_VERIFICATION", "PASSWORD_RESET_OTP"}) {
            var r = EmailRenderer.render(template, payload("{\"firstName\":\"Sam\",\"code\":\"123456\"}"));
            assertTrue(r.text().contains("123456"), template);
            assertTrue(r.text().contains("10 minutes"), template);
            assertTrue(r.html().contains("123456"), template);
        }
    }

    @Test
    void passwordResetUsesThirtyMinuteDefault() throws Exception {
        var r = EmailRenderer.render("PASSWORD_RESET", payload("{\"firstName\":\"Sam\",\"resetUrl\":\"https://x.test/r\"}"));
        assertTrue(r.text().contains("30 minutes"));
    }

    @Test
    void rejectsUnknownTemplatesAndMarksSecretsSensitive() {
        assertThrows(IllegalArgumentException.class, () -> EmailRenderer.render("NOPE", MAPPER.createObjectNode()));
        assertTrue(EmailRenderer.SENSITIVE_TEMPLATES.contains("LOGIN_VERIFICATION"));
        assertFalse(EmailRenderer.SENSITIVE_TEMPLATES.contains("SECURITY_NOTICE"));
    }
}
