package com.citisphere.core.planning;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Scenarios: reads the request, calls ScenariosService, returns its result. No business rules here. */
@RestController
@RequestMapping("/scenarios")
public class ScenariosController {

    private final ScenariosService service;

    public ScenariosController(ScenariosService service) {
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

    @PostMapping
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(CurrentUser.require(), json);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(CurrentUser.require(), id, json);
    }

    @GetMapping("/{id}/compare")
    public Map<String, Object> compare(@PathVariable String id, @RequestParam(required = false) String againstId) {
        return service.compare(CurrentUser.require(), id, againstId);
    }
}
