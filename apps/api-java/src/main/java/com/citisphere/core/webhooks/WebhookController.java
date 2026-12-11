package com.citisphere.core.webhooks;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Webhook: reads the request, calls WebhookService, returns its result. No business rules here. */
@RestController
@RequestMapping("/webhooks")
public class WebhookController {

    private final WebhookService service;

    public WebhookController(WebhookService service) {
        this.service = service;
    }

    @GetMapping
    public Map<String, Object> list() {
        return service.list();
    }

    @GetMapping("/events")
    public List<String> eventList() {
        return service.eventList();
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(json);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(id, json);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> remove(@PathVariable String id) {
        return service.remove(id);
    }

    @PostMapping("/{id}/test")
    public Map<String, Object> test(@PathVariable String id) {
        return service.test(id);
    }
}
