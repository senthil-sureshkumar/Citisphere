package com.citisphere.core.recruitment;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Recruitment: reads the request, calls RecruitmentService, returns its result. No business rules here. */
@RestController
@RequestMapping("/recruitment")
public class RecruitmentController {

    private final RecruitmentService service;

    public RecruitmentController(RecruitmentService service) {
        this.service = service;
    }

    @GetMapping("/demands")
    public List<Map<String, Object>> demands() {
        return service.demands();
    }

    @PostMapping("/demands/from-workforce-plan/{planId}")
    public Map<String, Object> createDemand(@PathVariable String planId) {
        return service.createDemand(planId);
    }

    @GetMapping("/jobs")
    public List<Map<String, Object>> jobs() {
        return service.jobs();
    }

    @GetMapping("/applications")
    public List<Map<String, Object>> applications() {
        return service.applications();
    }

    @PostMapping("/jobs")
    public Map<String, Object> createJob(@RequestBody JsonNode json) {
        return service.createJob(json);
    }

    @PatchMapping("/jobs/{id}")
    public Map<String, Object> updateJob(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateJob(id, json);
    }

    @PostMapping("/applications")
    public Map<String, Object> createApplication(@RequestBody JsonNode json) {
        return service.createApplication(json);
    }

    @PatchMapping("/applications/{id}/stage")
    public Map<String, Object> updateStage(@PathVariable String id, @RequestBody JsonNode json) {
        return service.updateStage(id, json);
    }

    @PostMapping("/applications/{id}/convert")
    public Map<String, Object> convert(@PathVariable String id, @RequestBody JsonNode json) {
        return service.convert(id, json);
    }
}
