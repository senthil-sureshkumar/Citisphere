package com.citisphere.core.documents;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.AuditWriter;
import com.citisphere.core.common.Db;
import com.citisphere.core.common.Rows;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.storage.FileSignatures;
import com.citisphere.core.storage.StorageService;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Documents: rules and queries. */
@Service
public class DocumentsService {

    private static final Pattern FILE_NAME = Pattern.compile("^[^\\\\/\\x00-\\x1f\\x7f]+$");
    private final Db db;
    private final AuditWriter audit;
    private final StorageService storage;

    public DocumentsService(Db db, AuditWriter audit, StorageService storage) {
        this.db = db;
        this.audit = audit;
        this.storage = storage;
    }

    /* ---------------- documents ---------------- */

    private boolean docsLimitedToSelf(AuthContext auth) {
        return !Access.isOrganizationHr(auth);
    }

    private static void discard(java.io.InputStream in, long limit) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        long read = 0;
        int n;
        while (read < limit && (n = in.read(buffer)) != -1) read += n;
    }

    private Map<String, Object> accessibleDocument(AuthContext auth, String id) {
        return db.one("SELECT * FROM \"EmployeeDocument\" WHERE \"id\" = :id AND \"organizationId\" = :org" + (Access.isOrganizationHr(auth) ? "" : " AND \"employeeId\" = :emp"),
                Db.params("id", id, "org", auth.organizationId(), "emp", auth.employeeId())).orElseThrow(() -> ApiException.notFound("Document not found"));
    }

    public List<Map<String, Object>> documents(AuthContext auth, String scope) {
        boolean self = "mine".equals(scope) || docsLimitedToSelf(auth);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.rows("""
                SELECT d.*, e."firstName" AS "e_first", e."lastName" AS "e_last" FROM "EmployeeDocument" d JOIN "Employee" e ON e."id" = d."employeeId"
                WHERE d."organizationId" = :org""" + (self ? " AND d.\"employeeId\" = :emp" : "") + " ORDER BY d.\"createdAt\" DESC",
                Db.params("org", auth.organizationId(), "emp", auth.employeeId()))) {
            Map<String, Object> m = Rows.strip(r, "e_");
            m.put("employee", Db.row("id", r.get("employeeId"), "firstName", r.get("e_first"), "lastName", r.get("e_last")));
            out.add(m);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> upload(AuthContext auth, HttpServletRequest request, String employeeId, String category, String title, String fileName) throws IOException {
        String target = employeeId == null || employeeId.isEmpty() ? auth.employeeId() : employeeId;
        if (!target.equals(auth.employeeId()) && !Access.isOrganizationHr(auth)) throw ApiException.forbidden("Only HR can add documents to another employee record");
        String cat = category;
        if (!List.of("CONTRACT", "IDENTITY", "PAYROLL", "POLICY", "OTHER").contains(cat)) throw ApiException.badRequest("category must be a valid enum value");
        if (title.isBlank() || title.length() > 120) throw ApiException.badRequest("title must not be empty or longer than 120 characters");
        if (fileName.isBlank() || fileName.length() > 180 || !FILE_NAME.matcher(fileName).matches()) throw ApiException.badRequest("fileName is not valid");
        if (db.count("SELECT count(*) FROM \"Employee\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", target, "org", auth.organizationId())) == 0) throw ApiException.notFound("Employee not found");
        String ct = request.getContentType() == null ? "" : request.getContentType().split(";", 2)[0].trim().toLowerCase();
        if (!FileSignatures.allowedTypes().contains(ct)) throw ApiException.of(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "This file type is not allowed");
        long declared = request.getContentLengthLong();
        if (declared < 0) throw ApiException.of(HttpStatus.LENGTH_REQUIRED, "Send the file with a Content-Length header");
        if (declared < 1) throw ApiException.badRequest("The document is empty");
        if (declared > FileSignatures.MAX_DOCUMENT_BYTES) {
            // Nothing is stored. The body is read and thrown away (up to 100 MB) so the client is still sending when the 413 goes out;
            // answering and closing mid-upload makes the connection reset before the client or a proxy can read the status.
            discard(request.getInputStream(), Math.min(declared, 100_000_000L));
            throw ApiException.of(HttpStatus.PAYLOAD_TOO_LARGE, "Documents must be 25 MB or smaller");
        }
        StorageService.Saved stored = storage.saveStream(auth.organizationId(), target, request.getInputStream(), ct, declared);
        String id;
        try {
            id = db.insert("EmployeeDocument", Db.row("organizationId", auth.organizationId(), "employeeId", target, "category", cat, "title", title.trim(),
                    "fileName", fileName.trim(), "storageKey", stored.key(), "contentType", ct, "sizeBytes", (int) stored.sizeBytes(), "uploadedByUserId", auth.userId(),
                    "createdAt", Db.NOW, "updatedAt", Db.NOW));
            audit.record(auth.organizationId(), auth.userId(), "EMPLOYEE_DOCUMENT_ADDED", "EmployeeDocument", id, Map.of("employeeId", target, "category", cat));
        } catch (RuntimeException e) {
            storage.remove(stored.key());
            throw e;
        }
        return db.byId("EmployeeDocument", id);
    }

    @Transactional
    public Map<String, Object> deleteDocument(AuthContext auth, String id) {
        var doc = db.one("SELECT * FROM \"EmployeeDocument\" WHERE \"id\" = :id AND \"organizationId\" = :org", Db.params("id", id, "org", auth.organizationId()))
                .orElseThrow(() -> ApiException.notFound("Document not found"));
        boolean uploadedByCaller = doc.get("uploadedByUserId") != null && doc.get("uploadedByUserId").equals(auth.userId());
        if (!Access.isOrganizationHr(auth) && !(doc.get("employeeId").equals(auth.employeeId()) && uploadedByCaller)) throw ApiException.forbidden("You cannot delete this document");
        db.update("DELETE FROM \"EmployeeDocument\" WHERE \"id\" = :id", Db.params("id", id));
        storage.remove((String) doc.get("storageKey"));
        audit.record(auth.organizationId(), auth.userId(), "EMPLOYEE_DOCUMENT_DELETED", "EmployeeDocument", id, null);
        return Map.of("deleted", true);
    }

    public ResponseEntity<byte[]> documentContent(AuthContext auth, String id, String preview) {
        var doc = accessibleDocument(auth, id);
        byte[] content = storage.read((String) doc.get("storageKey"));
        String type = (String) doc.get("contentType");
        boolean previewable = type.matches("^(application/pdf|image/(png|jpeg)|text/plain)$");
        String disposition = ("1".equals(preview) && previewable ? "inline" : "attachment") + "; filename=\"" + ((String) doc.get("fileName")).replaceAll("[\"\\\\\\r\\n]", "_") + "\"";
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, type).header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .header("X-Content-Type-Options", "nosniff").header("Content-Security-Policy", "default-src 'none'; sandbox").body(content);
    }

    public Map<String, Object> downloadUrl(AuthContext auth, String id) {
        var doc = accessibleDocument(auth, id);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("url", storage.downloadUrl((String) doc.get("storageKey")));
        m.put("expiresInSeconds", 300);
        return m;
    }
}
