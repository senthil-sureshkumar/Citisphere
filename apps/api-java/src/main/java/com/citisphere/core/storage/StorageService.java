package com.citisphere.core.storage;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Runtime;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.ServerSideEncryption;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

/**
 * STORAGE_DRIVER=local keeps files under STORAGE_ROOT; STORAGE_DRIVER=s3 uses S3_BUCKET,
 * S3_REGION, S3_ENDPOINT, S3_FORCE_PATH_STYLE, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_SERVER_SIDE_ENCRYPTION and
 * S3_KMS_KEY_ID. Production-like environments must use s3.
 */
@Service
public class StorageService {

    public record Saved(String key, long sizeBytes) {
    }

    private final boolean s3Driver;
    private final Path root;
    private final String bucket;
    private final S3Client s3;
    private final S3Presigner presigner;

    private static String env(String name) {
        String v = System.getenv(name);
        return v == null ? "" : v;
    }

    public StorageService() {
        String driver = System.getenv().getOrDefault("STORAGE_DRIVER", "local").toLowerCase();
        this.s3Driver = driver.equals("s3");
        if (Runtime.isProductionLike() && !s3Driver) throw new IllegalStateException("Production document storage requires STORAGE_DRIVER=s3");
        String configured = env("STORAGE_ROOT");
        this.root = Paths.get(configured.isEmpty() ? ".citisphere-storage" : configured).toAbsolutePath().normalize();
        if (s3Driver) {
            this.bucket = env("S3_BUCKET");
            if (bucket.isEmpty()) throw new IllegalStateException("S3_BUCKET is required when STORAGE_DRIVER=s3");
            String region = env("S3_REGION").isEmpty() ? "auto" : env("S3_REGION");
            var builder = S3Client.builder().region(Region.of(region))
                    .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled("true".equals(env("S3_FORCE_PATH_STYLE"))).build());
            var presignBuilder = S3Presigner.builder().region(Region.of(region))
                    .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled("true".equals(env("S3_FORCE_PATH_STYLE"))).build());
            if (!env("S3_ENDPOINT").isEmpty()) {
                builder.endpointOverride(URI.create(env("S3_ENDPOINT")));
                presignBuilder.endpointOverride(URI.create(env("S3_ENDPOINT")));
            }
            if (!env("S3_ACCESS_KEY_ID").isEmpty() && !env("S3_SECRET_ACCESS_KEY").isEmpty()) {
                var creds = StaticCredentialsProvider.create(AwsBasicCredentials.create(env("S3_ACCESS_KEY_ID"), env("S3_SECRET_ACCESS_KEY")));
                builder.credentialsProvider(creds);
                presignBuilder.credentialsProvider(creds);
            }
            this.s3 = builder.build();
            this.presigner = presignBuilder.build();
        } else {
            this.bucket = "";
            this.s3 = null;
            this.presigner = null;
        }
    }

    /** Local driver rooted at a given folder; used by tests. */
    StorageService(Path rootDir) {
        this.s3Driver = false;
        this.root = rootDir.toAbsolutePath().normalize();
        this.bucket = "";
        this.s3 = null;
        this.presigner = null;
    }

    private Path path(String key) {
        Path target = root.resolve(key).normalize();
        if (!target.startsWith(root.toString() + java.io.File.separator)) throw ApiException.badRequest("Invalid document storage key");
        return target;
    }

    private PutObjectRequest putRequest(String key, String contentType, Long length) {
        var b = PutObjectRequest.builder().bucket(bucket).key(key).contentType(contentType);
        if (length != null) b.contentLength(length);
        String sse = env("S3_SERVER_SIDE_ENCRYPTION");
        if (sse.equalsIgnoreCase("none")) {
            // no server-side encryption header
        } else if (sse.equals("aws:kms")) {
            b.serverSideEncryption(ServerSideEncryption.AWS_KMS);
            if (!env("S3_KMS_KEY_ID").isEmpty()) b.ssekmsKeyId(env("S3_KMS_KEY_ID"));
        } else {
            b.serverSideEncryption(ServerSideEncryption.AES256);
        }
        return b.build();
    }

    private static String newKey(String organizationId, String employeeId) {
        return organizationId + "/" + employeeId + "/" + UUID.randomUUID();
    }

    public Saved save(String organizationId, String employeeId, byte[] content, String contentType) {
        if (content.length == 0 || content.length > FileSignatures.MAX_DOCUMENT_BYTES) throw ApiException.badRequest("Document must contain between 1 byte and 25 MB");
        if (!FileSignatures.matches(contentType, content)) throw ApiException.badRequest("Document content does not match its allowed file type");
        String key = newKey(organizationId, employeeId);
        if (s3Driver) {
            s3.putObject(putRequest(key, contentType, (long) content.length), RequestBody.fromBytes(content));
        } else {
            try {
                Path target = path(key);
                Files.createDirectories(target.getParent());
                Files.write(target, content, java.nio.file.StandardOpenOption.CREATE_NEW);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        }
        return new Saved(key, content.length);
    }

    /** Checks length, type signature and (for text) binary bytes while the upload streams past. */
    private static final class GuardedStream extends FilterInputStream {
        private final long declared;
        private final boolean text;
        private final String contentType;
        private final byte[] head = new byte[FileSignatures.SIGNATURE_BYTES];
        private int headLen;
        private long received;
        private boolean verified;

        GuardedStream(InputStream in, String contentType, long declared) {
            super(in);
            this.declared = declared;
            this.contentType = contentType;
            this.text = contentType.equalsIgnoreCase("text/plain");
        }

        private void seen(byte[] buf, int off, int n) {
            received += n;
            if (received > declared) throw ApiException.badRequest("The upload is longer than its declared length");
            for (int i = 0; i < n; i++) {
                if (text && buf[off + i] == 0) throw ApiException.badRequest("Document content does not match its allowed file type");
                if (headLen < head.length) head[headLen++] = buf[off + i];
            }
            if (!verified && headLen == head.length) check();
        }

        private void check() {
            verified = true;
            if (!FileSignatures.matches(contentType, Arrays.copyOf(head, headLen))) throw ApiException.badRequest("Document content does not match its allowed file type");
        }

        @Override
        public int read() throws IOException {
            int b = super.read();
            if (b == -1) {
                finish();
            } else {
                seen(new byte[] {(byte) b}, 0, 1);
            }
            return b;
        }

        @Override
        public int read(byte[] buf, int off, int len) throws IOException {
            int n = super.read(buf, off, len);
            if (n == -1) finish();
            else seen(buf, off, n);
            return n;
        }

        private void finish() {
            if (received == 0) throw ApiException.badRequest("The document is empty");
            if (received != declared) throw ApiException.badRequest("The upload ended before its declared length");
            if (!verified) check();
        }
    }

    /**
     * Stores an upload as it arrives. Local files go to a .part file and are renamed once the whole file is accepted;
     * an S3 put that fails stores no object, so nothing is visible under the final key until the file is valid.
     */
    public Saved saveStream(String organizationId, String employeeId, InputStream source, String contentType, long declaredBytes) {
        String key = newKey(organizationId, employeeId);
        if (s3Driver) {
            try (GuardedStream guarded = new GuardedStream(source, contentType, declaredBytes)) {
                s3.putObject(putRequest(key, contentType, declaredBytes), RequestBody.fromInputStream(guarded, declaredBytes));
            } catch (ApiException e) {
                throw e;
            } catch (RuntimeException e) {
                Throwable cause = e;
                while (cause != null) {
                    if (cause instanceof ApiException api) throw api;
                    cause = cause.getCause();
                }
                throw e;
            } catch (IOException e) {
                throw ApiException.badRequest("The upload was interrupted");
            }
            return new Saved(key, declaredBytes);
        }
        Path target = path(key);
        Path partial = target.resolveSibling(target.getFileName() + ".part");
        try {
            Files.createDirectories(target.getParent());
            try (GuardedStream guarded = new GuardedStream(source, contentType, declaredBytes)) {
                Files.copy(guarded, partial);
            }
            Files.move(partial, target, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            try { Files.deleteIfExists(partial); } catch (IOException ignored) { /* best effort */ }
            throw ApiException.badRequest("The upload was interrupted");
        } catch (RuntimeException e) {
            try { Files.deleteIfExists(partial); } catch (IOException ignored) { /* best effort */ }
            throw e;
        }
        return new Saved(key, declaredBytes);
    }

    public byte[] read(String key) {
        try {
            if (s3Driver) return s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(key).build()).asByteArray();
            return Files.readAllBytes(path(key));
        } catch (IOException | RuntimeException e) {
            throw ApiException.notFound("Document file is unavailable");
        }
    }

    /** A five-minute signed download link for S3; local storage has none. */
    public String downloadUrl(String key) {
        if (!s3Driver) return null;
        var request = GetObjectPresignRequest.builder().signatureDuration(Duration.ofMinutes(5))
                .getObjectRequest(GetObjectRequest.builder().bucket(bucket).key(key).build()).build();
        return presigner.presignGetObject(request).url().toString();
    }

    public void remove(String key) {
        if (s3Driver) {
            s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
            return;
        }
        try {
            Files.deleteIfExists(path(key));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
