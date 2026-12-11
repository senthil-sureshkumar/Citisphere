package com.citisphere.core.platform;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Platform: reads the request, calls PlatformService, returns its result. No business rules here. */
@RestController
@RequestMapping("/platform")
public class PlatformController {

    private final PlatformService service;

    public PlatformController(PlatformService service) {
        this.service = service;
    }

    @PostMapping("/auth/login")
    public Map<String, Object> login(@RequestBody JsonNode json) {
        return service.login(json);
    }

    @GetMapping("/access-requests")
    public List<Map<String, Object>> accessRequests(@RequestHeader(value = "Authorization", required = false) String auth) {
        return service.accessRequests(auth);
    }

    @PatchMapping("/access-requests/{id}")
    public Map<String, Object> updateAccessRequest(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id, @RequestBody JsonNode json) {
        return service.updateAccessRequest(auth, id, json);
    }

    @GetMapping("/organizations")
    public List<Map<String, Object>> organizations(@RequestHeader(value = "Authorization", required = false) String auth) {
        return service.organizations(auth);
    }

    @PostMapping("/organizations")
    public Map<String, Object> create(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody JsonNode json) {
        return service.create(auth, json);
    }

    @PatchMapping("/organizations/{id}")
    public Map<String, Object> update(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id, @RequestBody JsonNode json) {
        return service.update(auth, id, json);
    }

    @DeleteMapping("/organizations/{id}")
    public Map<String, Object> retire(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id, @RequestBody JsonNode json) {
        return service.retire(auth, id, json);
    }
}
