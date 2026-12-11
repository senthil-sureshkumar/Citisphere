package com.citisphere.core.engagement;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Engagement: reads the request, calls EngagementService, returns its result. No business rules here. */
@RestController
@RequestMapping("/engagement")
public class EngagementController {

    private final EngagementService service;

    public EngagementController(EngagementService service) {
        this.service = service;
    }

    @GetMapping("/pulses")
    public List<Map<String, Object>> list() {
        return service.list(CurrentUser.require());
    }

    @PostMapping("/pulses")
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(CurrentUser.require(), json);
    }

    @PatchMapping("/pulses/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(CurrentUser.require(), id, json);
    }

    @PostMapping("/pulses/{id}/respond")
    public Map<String, Object> respond(@PathVariable String id, @RequestBody JsonNode json) {
        return service.respond(CurrentUser.require(), id, json);
    }

    @GetMapping("/pulses/{id}/analytics")
    public Map<String, Object> analytics(@PathVariable String id) {
        return service.analytics(CurrentUser.require(), id);
    }
}
