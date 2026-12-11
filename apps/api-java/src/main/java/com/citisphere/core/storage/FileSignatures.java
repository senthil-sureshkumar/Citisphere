package com.citisphere.core.storage;

import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

/** Leading-byte checks so a file's content has to match its declared type. */
public final class FileSignatures {

    public static final long MAX_DOCUMENT_BYTES = 25_000_000L;
    public static final int SIGNATURE_BYTES = 8;

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
    private static final byte[] OLE2 = {(byte) 0xd0, (byte) 0xcf, 0x11, (byte) 0xe0, (byte) 0xa1, (byte) 0xb1, 0x1a, (byte) 0xe1};

    private static final Map<String, Predicate<byte[]>> SIGNATURES = Map.of(
            "application/pdf", h -> h.length >= 5 && new String(h, 0, 5, java.nio.charset.StandardCharsets.ISO_8859_1).equals("%PDF-"),
            "image/png", h -> h.length >= PNG.length && Arrays.equals(Arrays.copyOf(h, PNG.length), PNG),
            "image/jpeg", h -> h.length >= 3 && (h[0] & 0xff) == 0xff && (h[1] & 0xff) == 0xd8 && (h[2] & 0xff) == 0xff,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document", h -> h.length >= 4 && h[0] == 0x50 && h[1] == 0x4b,
            "application/msword", h -> h.length >= OLE2.length && Arrays.equals(Arrays.copyOf(h, OLE2.length), OLE2),
            "text/plain", h -> { for (byte b : h) if (b == 0) return false; return true; });

    private FileSignatures() {
    }

    public static Set<String> allowedTypes() {
        return SIGNATURES.keySet();
    }

    public static boolean matches(String contentType, byte[] head) {
        var check = SIGNATURES.get(contentType.toLowerCase());
        return check != null && check.test(head.length > SIGNATURE_BYTES ? Arrays.copyOf(head, SIGNATURE_BYTES) : head);
    }
}
