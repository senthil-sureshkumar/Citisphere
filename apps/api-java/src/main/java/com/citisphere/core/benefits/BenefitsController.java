package com.citisphere.core.benefits;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Benefits: reads the request, calls BenefitsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/benefits")
public class BenefitsController {

    private final BenefitsService service;

    public BenefitsController(BenefitsService service) {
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

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(CurrentUser.require(), id, json);
    }

    @PostMapping("/enrollments")
    public Map<String, Object> enroll(@RequestBody JsonNode json) {
        return service.enroll(CurrentUser.require(), json);
    }
}
