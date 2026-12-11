package com.citisphere.core.accessrequests;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for AccessRequests: reads the request, calls AccessRequestsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/access-requests")
public class AccessRequestsController {

    private final AccessRequestsService service;

    public AccessRequestsController(AccessRequestsService service) {
        this.service = service;
    }

    @PostMapping
    public Map<String, Object> submit(@RequestBody JsonNode json) {
        return service.submit(json);
    }
}
