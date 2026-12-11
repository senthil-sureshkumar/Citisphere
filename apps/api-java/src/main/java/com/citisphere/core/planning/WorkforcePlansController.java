package com.citisphere.core.planning;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for WorkforcePlans: reads the request, calls WorkforcePlansService, returns its result. No business rules here. */
@RestController
@RequestMapping("/workforce-plans")
public class WorkforcePlansController {

    private final WorkforcePlansService service;

    public WorkforcePlansController(WorkforcePlansService service) {
        this.service = service;
    }

    @GetMapping("/options")
    public Map<String, Object> options() {
        return service.options(CurrentUser.require());
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return service.list(CurrentUser.require());
    }

    @GetMapping("/{id}")
    public Map<String, Object> view(@PathVariable String id) {
        return service.view(CurrentUser.require(), id);
    }

    @GetMapping("/{id}/trace")
    public Map<String, Object> trace(@PathVariable String id) {
        return service.trace(CurrentUser.require(), id);
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(CurrentUser.require(), json);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(CurrentUser.require(), id, json);
    }

    @PostMapping("/{id}/submit")
    public Map<String, Object> submit(@PathVariable String id) {
        return service.submit(id);
    }

    @PostMapping("/{id}/approve")
    public Map<String, Object> approve(@PathVariable String id, @RequestBody JsonNode json) {
        return service.approve(id, json);
    }

    @PostMapping("/{id}/reject")
    public Map<String, Object> reject(@PathVariable String id, @RequestBody JsonNode json) {
        return service.reject(id, json);
    }

    @PostMapping("/{id}/archive")
    public Map<String, Object> archive(@PathVariable String id, @RequestBody(required = false) JsonNode json) {
        return service.archive(CurrentUser.require(), id, json);
    }
}
