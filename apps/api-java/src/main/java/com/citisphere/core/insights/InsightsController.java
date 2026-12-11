package com.citisphere.core.insights;

import com.citisphere.core.security.CurrentUser;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for Insights: reads the request, calls InsightsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/insights")
public class InsightsController {

    private final InsightsService service;

    public InsightsController(InsightsService service) {
        this.service = service;
    }

    @GetMapping("/history/headcount")
    public Map<String, Object> headcount(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.headcount(CurrentUser.require(), from, to);
    }

    @GetMapping("/history/joins-exits")
    public Map<String, Object> joinsExits(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.joinsExits(CurrentUser.require(), from, to);
    }

    @GetMapping("/history/movements")
    public Map<String, Object> movements(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.movements(CurrentUser.require(), from, to);
    }

    @GetMapping({"/workforce", "/summary"})
    public Map<String, Object> summaryRoute(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.summaryRoute(from, to);
    }

    @GetMapping("/report.csv")
    public ResponseEntity<byte[]> report(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.report(from, to);
    }

    @GetMapping("/explainable")
    public Map<String, Object> explainable() {
        return service.explainable(CurrentUser.require());
    }
}
