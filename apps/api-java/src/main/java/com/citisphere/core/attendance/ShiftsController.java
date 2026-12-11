package com.citisphere.core.attendance;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Shifts: reads the request, calls ShiftsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/attendance")
public class ShiftsController {

    private final ShiftsService service;

    public ShiftsController(ShiftsService service) {
        this.service = service;
    }

    @GetMapping("/my-shift")
    public Map<String, Object> mine() {
        return service.mine(CurrentUser.require());
    }

    @GetMapping("/shifts")
    public List<Map<String, Object>> list() {
        return service.list();
    }

    @PostMapping("/shifts")
    public Map<String, Object> create(@RequestBody JsonNode json) {
        return service.create(json);
    }

    @PatchMapping("/shifts/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody JsonNode json) {
        return service.update(id, json);
    }

    @DeleteMapping("/shifts/{id}")
    public Map<String, Object> remove(@PathVariable String id) {
        return service.remove(id);
    }

    @PutMapping("/shift-assignments")
    public Map<String, Object> assign(@RequestBody JsonNode json) {
        return service.assign(json);
    }
}
