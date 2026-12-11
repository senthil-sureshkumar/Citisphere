package com.citisphere.core.attendance;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for attendance. */
@RestController
public class AttendanceController {

    private final AttendanceService service;

    public AttendanceController(AttendanceService service) {
        this.service = service;
    }

    @GetMapping("/attendance")
    public List<Map<String, Object>> attendance(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.attendance(CurrentUser.require(), from, to);
    }

    @GetMapping("/attendance/today")
    public Map<String, Object> today() {
        return service.today(CurrentUser.require());
    }

    @GetMapping("/attendance/team")
    public List<Map<String, Object>> team(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.team(CurrentUser.require(), from, to);
    }

    @PostMapping("/attendance/check-in")
    public Map<String, Object> checkIn(@RequestBody(required = false) JsonNode json) {
        return service.checkIn(CurrentUser.require(), json);
    }

    @PostMapping("/attendance/check-out")
    public Map<String, Object> checkOut(@RequestBody(required = false) JsonNode json) {
        return service.checkOut(CurrentUser.require(), json);
    }

    @PatchMapping("/attendance/{id}")
    public Map<String, Object> adjust(@PathVariable String id, @RequestBody JsonNode json) {
        return service.adjust(id, json);
    }
}
