package com.citisphere.core.webhooks;

import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** HMAC signing over "timestamp.body" and the public-HTTPS-only URL guard. */
public final class WebhookSigning {

    public static final List<String> EVENTS = List.of("leave.approved", "leave.rejected", "webhook.test");

    private WebhookSigning() {
    }

    public static String sign(String secret, String timestamp, String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return "sha256=" + HexFormat.of().formatHex(mac.doFinal((timestamp + "." + body).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean verify(String secret, String timestamp, String body, String signature) {
        return MessageDigest.isEqual(sign(secret, timestamp, body).getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));
    }

    public static boolean isPrivateAddress(String address) {
        String value = address.toLowerCase();
        if (value.startsWith("::ffff:") && value.indexOf('.') > 0) return isPrivateAddress(value.substring(7));
        if (value.matches("\\d{1,3}(\\.\\d{1,3}){3}")) {
            String[] p = value.split("\\.");
            int a = Integer.parseInt(p[0]);
            int b = Integer.parseInt(p[1]);
            return a == 0 || a == 10 || a == 127 || (a == 169 && b == 254) || (a == 172 && b >= 16 && b <= 31)
                    || (a == 192 && b == 168) || (a == 100 && b >= 64 && b <= 127) || a >= 224;
        }
        return value.equals("::1") || value.equals("::") || value.equals("0:0:0:0:0:0:0:1") || value.equals("0:0:0:0:0:0:0:0")
                || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80");
    }

    /** Returns a problem description, or null when the URL is acceptable. */
    public static String urlProblem(String url, boolean allowLocal) {
        URI uri;
        try {
            uri = URI.create(url);
            if (uri.getScheme() == null || uri.getHost() == null) return "Enter a valid URL";
        } catch (IllegalArgumentException e) {
            return "Enter a valid URL";
        }
        String scheme = uri.getScheme().toLowerCase();
        if (allowLocal) return scheme.equals("https") || scheme.equals("http") ? null : "Use an http or https URL";
        if (!scheme.equals("https")) return "Webhook URLs must use https";
        if (uri.getUserInfo() != null) return "The URL must not contain credentials";
        String host = uri.getHost().replaceAll("^\\[|\\]$", "");
        InetAddress[] addresses;
        try {
            addresses = InetAddress.getAllByName(host);
        } catch (Exception e) {
            return "The host could not be resolved";
        }
        if (addresses.length == 0) return "The host could not be resolved";
        for (InetAddress a : addresses) {
            String text = a.getHostAddress();
            if (isPrivateAddress(text) || a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress()) {
                return "Webhook URLs must point to a public address";
            }
        }
        return null;
    }
}
