package com.citisphere.core.documents;

import com.citisphere.core.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for documents. */
@RestController
public class DocumentsController {

    private final DocumentsService service;

    public DocumentsController(DocumentsService service) {
        this.service = service;
    }

    @GetMapping("/documents")
    public List<Map<String, Object>> documents(@RequestParam(required = false) String scope) {
        return service.documents(CurrentUser.require(), scope);
    }

    @PostMapping("/documents/upload")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> upload(HttpServletRequest request, @RequestParam(required = false) String employeeId, @RequestParam String category,
            @RequestParam String title, @RequestParam String fileName) throws IOException {
        return service.upload(CurrentUser.require(), request, employeeId, category, title, fileName);
    }

    @DeleteMapping("/documents/{id}")
    public Map<String, Object> deleteDocument(@PathVariable String id) {
        return service.deleteDocument(CurrentUser.require(), id);
    }

    @GetMapping("/documents/{id}/content")
    public ResponseEntity<byte[]> documentContent(@PathVariable String id, @RequestParam(required = false) String preview) {
        return service.documentContent(CurrentUser.require(), id, preview);
    }

    @GetMapping("/documents/{id}/download-url")
    public Map<String, Object> downloadUrl(@PathVariable String id) {
        return service.downloadUrl(CurrentUser.require(), id);
    }
}
