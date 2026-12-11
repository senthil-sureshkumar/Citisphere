package com.citisphere.core.storage;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.citisphere.core.common.ApiException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** Upload-guard behaviour of the local driver (the port of upload-guard.spec.ts and storage.service.spec.ts). */
class StorageServiceTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};

    private static StorageService service() throws Exception {
        return new StorageService(Files.createTempDirectory("citisphere-storage"));
    }

    private static byte[] png(int extra) {
        byte[] file = Arrays.copyOf(PNG, PNG.length + extra);
        Arrays.fill(file, PNG.length, file.length, (byte) 1);
        return file;
    }

    @Test
    void storesAndReadsBackAValidUpload() throws Exception {
        StorageService storage = service();
        byte[] file = png(20);
        var saved = storage.saveStream("org", "emp", new ByteArrayInputStream(file), "image/png", file.length);
        assertArrayEquals(file, storage.read(saved.key()));
        assertNull(storage.downloadUrl(saved.key()));
        storage.remove(saved.key());
        assertThrows(ApiException.class, () -> storage.read(saved.key()));
    }

    @Test
    void rejectsContentThatDoesNotMatchTheDeclaredType() throws Exception {
        StorageService storage = service();
        byte[] bad = "not a pdf!!".getBytes(StandardCharsets.UTF_8);
        assertThrows(ApiException.class, () -> storage.saveStream("org", "emp", new ByteArrayInputStream(bad), "application/pdf", bad.length));
    }

    @Test
    void rejectsLongerShorterAndEmptyStreams() throws Exception {
        StorageService storage = service();
        byte[] five = "12345".getBytes(StandardCharsets.UTF_8);
        var longer = assertThrows(ApiException.class, () -> storage.saveStream("org", "emp", new ByteArrayInputStream(five), "text/plain", 4));
        assertTrue(longer.getMessage().contains("longer than its declared"));
        var shorter = assertThrows(ApiException.class, () -> storage.saveStream("org", "emp", new ByteArrayInputStream(five), "text/plain", 10));
        assertTrue(shorter.getMessage().contains("ended before"));
        var empty = assertThrows(ApiException.class, () -> storage.saveStream("org", "emp", new ByteArrayInputStream(new byte[0]), "text/plain", 1));
        assertTrue(empty.getMessage().contains("empty"));
    }

    @Test
    void rejectsBinaryBytesAnywhereInAPlainTextUpload() throws Exception {
        StorageService storage = service();
        byte[] mixed = new byte[] {'r', 'e', 'a', 'd', 'a', 'b', 'l', 'e', 0, 1, 2, 3};
        assertThrows(ApiException.class, () -> storage.saveStream("org", "emp", new ByteArrayInputStream(mixed), "text/plain", mixed.length));
    }

    @Test
    void judgesAFileShorterThanTheSignatureWindowOnTheBytesItHas() throws Exception {
        StorageService storage = service();
        byte[] tiny = "%PDF-".getBytes(StandardCharsets.ISO_8859_1);
        var saved = storage.saveStream("org", "emp", new ByteArrayInputStream(tiny), "application/pdf", tiny.length);
        assertArrayEquals(tiny, storage.read(saved.key()));
    }
}
