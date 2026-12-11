package com.citisphere.core.policies;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Policies: reads the request, calls PoliciesService, returns its result. No business rules here. */
@RestController
@RequestMapping("/policies")
public class PoliciesController {

    private final PoliciesService service;

    public PoliciesController(PoliciesService service) {
        this.service = service;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return service.list(CurrentUser.require());
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(CurrentUser.require(), json);
    }

    @PostMapping("/{id}/publish")
    public Map<String, Object> publish(@PathVariable String id) {
        return service.publish(CurrentUser.require(), id);
    }

    @PostMapping("/{id}/acknowledge")
    public Map<String, Object> acknowledge(@PathVariable String id) {
        return service.acknowledge(CurrentUser.require(), id);
    }
}
