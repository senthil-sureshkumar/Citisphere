package com.citisphere.core.talent;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Talent: reads the request, calls TalentService, returns its result. No business rules here. */
@RestController
@RequestMapping("/talent")
public class TalentController {

    private final TalentService service;

    public TalentController(TalentService service) {
        this.service = service;
    }

    @GetMapping("/goals")
    public List<Map<String, Object>> goals(@RequestParam(required = false) String scope) {
        return service.goals(CurrentUser.require(), scope);
    }

    @PostMapping("/goals")
    public Map<String, Object> createGoal(@RequestBody JsonNode json) {
        return service.createGoal(CurrentUser.require(), json);
    }

    @PostMapping("/goals/mine")
    public Map<String, Object> createMyGoal(@RequestBody JsonNode json) {
        return service.createMyGoal(CurrentUser.require(), json);
    }

    @PatchMapping("/goals/{id}")
    public Map<String, Object> updateGoal(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateGoal(CurrentUser.require(), id, json);
    }

    @GetMapping("/reviews")
    public List<Map<String, Object>> reviews(@RequestParam(required = false) String scope) {
        return service.reviews(CurrentUser.require(), scope);
    }

    @PostMapping("/reviews")
    public Map<String, Object> createReview(@RequestBody JsonNode json) {
        return service.createReview(CurrentUser.require(), json);
    }

    @PatchMapping("/reviews/{id}")
    public Map<String, Object> updateReview(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateReview(CurrentUser.require(), id, json);
    }

    @GetMapping("/courses")
    public List<Map<String, Object>> courses(@RequestParam(required = false) String scope) {
        return service.courses(CurrentUser.require(), scope);
    }

    @PostMapping("/courses")
    public Map<String, Object> createCourse(@RequestBody JsonNode json) {
        return service.createCourse(CurrentUser.require(), json);
    }

    @PatchMapping("/courses/{id}")
    public Map<String, Object> updateCourse(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateCourse(CurrentUser.require(), id, json);
    }

    @PostMapping("/enrollments")
    public Map<String, Object> enroll(@RequestBody JsonNode json) {
        return service.enroll(CurrentUser.require(), json);
    }

    @PatchMapping("/enrollments/{id}")
    public Map<String, Object> updateEnrollment(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateEnrollment(CurrentUser.require(), id, json);
    }
}
