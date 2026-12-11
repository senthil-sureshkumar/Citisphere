package com.citisphere.core.webhooks;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class WebhookSigningTest {

    @Test
    void signsAndVerifiesAndRejectsTamperingOrDifferentTimestamp() {
        String signature = WebhookSigning.sign("secret", "1700000000", "{\"a\":1}");
        assertTrue(WebhookSigning.verify("secret", "1700000000", "{\"a\":1}", signature));
        assertFalse(WebhookSigning.verify("secret", "1700000000", "{\"a\":2}", signature));
        assertFalse(WebhookSigning.verify("secret", "1700000001", "{\"a\":1}", signature));
        assertFalse(WebhookSigning.verify("other", "1700000000", "{\"a\":1}", signature));
        assertTrue(signature.startsWith("sha256="));
    }

    @Test
    void treatsInternalAddressesAsPrivate() {
        for (String address : new String[] {"127.0.0.1", "10.1.2.3", "192.168.0.9", "172.16.5.5", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"}) {
            assertTrue(WebhookSigning.isPrivateAddress(address), address);
        }
        assertFalse(WebhookSigning.isPrivateAddress("8.8.8.8"));
    }

    @Test
    void onlyAcceptsPublicHttpsUrls() {
        assertTrue(WebhookSigning.urlProblem("http://example.com/hook", false).contains("https"));
        assertTrue(WebhookSigning.urlProblem("https://127.0.0.1/hook", false).contains("public"));
        assertTrue(WebhookSigning.urlProblem("https://user:pw@8.8.8.8/hook", false).contains("credentials"));
        assertNull(WebhookSigning.urlProblem("https://8.8.8.8/hook", false));
        assertTrue(WebhookSigning.urlProblem("not a url", false).toLowerCase().contains("valid"));
        assertNull(WebhookSigning.urlProblem("http://localhost:9999/x", true));
        assertEquals(3, WebhookSigning.EVENTS.size());
    }
}
