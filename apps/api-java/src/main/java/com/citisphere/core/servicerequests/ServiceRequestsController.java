package com.citisphere.core.servicerequests;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for ServiceRequests: reads the request, calls ServiceRequestsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/service-requests")
public class ServiceRequestsController {

    private final ServiceRequestsService service;

    public ServiceRequestsController(ServiceRequestsService service) {
        this.service = service;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String scope) {
        return service.list(CurrentUser.require(), scope);
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(CurrentUser.require(), json);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(CurrentUser.require(), id, json);
    }
}
