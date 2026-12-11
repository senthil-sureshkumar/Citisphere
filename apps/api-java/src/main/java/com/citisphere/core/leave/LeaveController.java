package com.citisphere.core.leave;

import com.citisphere.core.common.Body;
import com.citisphere.core.domain.LeavePolicy;
import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/leave")
public class LeaveController {

    private final LeaveService leave;

    public LeaveController(LeaveService leave) {
        this.leave = leave;
    }

    @GetMapping("/balances")
    public List<Map<String, Object>> balances() {
        return leave.balances(CurrentUser.require());
    }

    @GetMapping("/policies")
    public List<Map<String, Object>> policies() {
        return leave.policies(CurrentUser.require());
    }

    @PostMapping("/policies")
    public LeavePolicy createPolicy(@RequestBody JsonNode body) {
        return leave.createPolicy(CurrentUser.require(), Body.of(body));
    }

    @PatchMapping("/policies/{id}")
    public LeavePolicy updatePolicy(@PathVariable String id, @RequestBody JsonNode body) {
        return leave.updatePolicy(CurrentUser.require(), id, Body.of(body));
    }

    @DeleteMapping("/policies/{id}")
    public Map<String, Object> deletePolicy(@PathVariable String id) {
        return leave.deletePolicy(CurrentUser.require(), id);
    }

    @GetMapping("/holidays")
    public List<Map<String, Object>> holidays(@RequestParam(required = false) String year) {
        return leave.holidays(CurrentUser.require(), year);
    }

    @PostMapping("/holidays")
    public Map<String, Object> createHoliday(@RequestBody JsonNode body) {
        return leave.createHoliday(CurrentUser.require(), Body.of(body));
    }

    @PatchMapping("/holidays/{id}")
    public Map<String, Object> updateHoliday(@PathVariable String id, @RequestBody JsonNode body) {
        return leave.updateHoliday(CurrentUser.require(), id, Body.of(body));
    }

    @DeleteMapping("/holidays/{id}")
    public Map<String, Object> deleteHoliday(@PathVariable String id) {
        return leave.deleteHoliday(CurrentUser.require(), id);
    }

    @GetMapping("/requests")
    public List<Map<String, Object>> list(@RequestParam(required = false) String scope) {
        return leave.list(CurrentUser.require(), scope);
    }

    @PostMapping("/requests")
    public Map<String, Object> create(@RequestBody JsonNode body) {
        return leave.create(CurrentUser.require(), Body.of(body));
    }

    @PatchMapping("/requests/{id}/decision")
    public Map<String, Object> decide(@PathVariable String id, @RequestBody JsonNode body) {
        return leave.decide(CurrentUser.require(), id, Body.of(body));
    }

    @PatchMapping("/requests/{id}/cancel")
    public Map<String, Object> cancel(@PathVariable String id) {
        return leave.cancel(CurrentUser.require(), id);
    }
}
