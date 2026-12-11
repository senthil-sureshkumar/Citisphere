package com.citisphere.core.lifecycle;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for lifecycle. */
@RestController
public class LifecycleController {

    private final LifecycleService service;

    public LifecycleController(LifecycleService service) {
        this.service = service;
    }

    @GetMapping("/lifecycle/plans")
    public List<Map<String, Object>> plans() {
        return service.plans(CurrentUser.require());
    }

    @GetMapping("/lifecycle/templates")
    public List<Map<String, Object>> templates() {
        return service.templates();
    }

    @PostMapping("/lifecycle/templates")
    public Map<String, Object> createTemplate(@RequestBody JsonNode json) {
        return service.createTemplate(json);
    }

    @PatchMapping("/lifecycle/templates/{id}")
    public Map<String, Object> updateTemplate(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateTemplate(id, json);
    }

    @DeleteMapping("/lifecycle/templates/{id}")
    public Map<String, Object> deleteTemplate(@PathVariable String id) {
        return service.deleteTemplate(id);
    }

    @PostMapping("/lifecycle/plans")
    public Map<String, Object> createPlan(@RequestBody JsonNode json) {
        return service.createPlan(json);
    }

    @PostMapping("/lifecycle/plans/{id}/cancel")
    public Map<String, Object> cancelPlan(@PathVariable String id) {
        return service.cancelPlan(id);
    }

    @PatchMapping("/lifecycle/tasks/{id}")
    public Map<String, Object> updateTask(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateTask(CurrentUser.require(), id, json);
    }
}
