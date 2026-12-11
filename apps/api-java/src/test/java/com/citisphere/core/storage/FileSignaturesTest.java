package com.citisphere.core.storage;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class FileSignaturesTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};

    @Test
    void acceptsMatchingSignatures() {
        assertTrue(FileSignatures.matches("image/png", PNG));
        assertTrue(FileSignatures.matches("application/pdf", "%PDF-1.7".getBytes(StandardCharsets.ISO_8859_1)));
        assertTrue(FileSignatures.matches("text/plain", "readable text".getBytes(StandardCharsets.UTF_8)));
        assertTrue(FileSignatures.matches("IMAGE/PNG", PNG));
    }

    @Test
    void judgesAShortFileOnTheBytesItHas() {
        assertTrue(FileSignatures.matches("application/pdf", "%PDF-".getBytes(StandardCharsets.ISO_8859_1)));
    }

    @Test
    void rejectsMismatchedOrUnknownTypes() {
        assertFalse(FileSignatures.matches("application/pdf", "not a pdf!!".getBytes(StandardCharsets.UTF_8)));
        assertFalse(FileSignatures.matches("image/png", "%PDF-1.7".getBytes(StandardCharsets.ISO_8859_1)));
        assertFalse(FileSignatures.matches("application/x-msdownload", new byte[] {0x4d, 0x5a}));
        assertFalse(FileSignatures.matches("text/plain", new byte[] {'a', 0x00, 'b'}));
    }
}
