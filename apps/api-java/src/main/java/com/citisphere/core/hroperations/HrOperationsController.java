package com.citisphere.core.hroperations;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for HrOperations: reads the request, calls HrOperationsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/hr-operations")
public class HrOperationsController {

    private final HrOperationsService service;

    public HrOperationsController(HrOperationsService service) {
        this.service = service;
    }

    @GetMapping("/assets")
    public List<Map<String, Object>> assets(@RequestParam(required = false) String scope) {
        return service.assets(CurrentUser.require(), scope);
    }

    @PostMapping("/assets")
    public Map<String, Object> createAsset(@RequestBody JsonNode json) {
        return service.createAsset(CurrentUser.require(), json);
    }

    @PatchMapping("/assets/{id}/assign")
    public Map<String, Object> assign(@PathVariable String id, @RequestBody JsonNode json) {
        return service.assign(CurrentUser.require(), id, json);
    }

    @PatchMapping("/assets/{id}/return")
    public Map<String, Object> returnAsset(@PathVariable String id, @RequestBody(required = false) JsonNode json) {
        return service.returnAsset(CurrentUser.require(), id, json);
    }

    @GetMapping("/expenses")
    public List<Map<String, Object>> expenses(@RequestParam(required = false) String scope) {
        return service.expenses(CurrentUser.require(), scope);
    }

    @PostMapping("/expenses")
    public Map<String, Object> createExpense(@RequestBody JsonNode json) {
        return service.createExpense(CurrentUser.require(), json);
    }

    @PatchMapping("/expenses/{id}/decision")
    public Map<String, Object> decide(@PathVariable String id, @RequestBody JsonNode json) {
        return service.decide(CurrentUser.require(), id, json);
    }

    @PatchMapping("/expenses/{id}/paid")
    public Map<String, Object> markPaid(@PathVariable String id) {
        return service.markPaid(CurrentUser.require(), id);
    }
}
