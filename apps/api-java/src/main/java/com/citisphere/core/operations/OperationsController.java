package com.citisphere.core.operations;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for Operations: reads the request, calls OperationsService, returns its result. No business rules here. */
@RestController
public class OperationsController {

    private final OperationsService service;

    public OperationsController(OperationsService service) {
        this.service = service;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return service.health();
    }

    @GetMapping("/ready")
    public ResponseEntity<Map<String, Object>> ready() {
        return service.ready();
    }

    @GetMapping(value = "/metrics", produces = "text/plain;version=0.0.4;charset=utf-8")
    public String metrics(@RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.metrics(authorization);
    }
}
