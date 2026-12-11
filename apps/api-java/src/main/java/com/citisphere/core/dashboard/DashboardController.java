package com.citisphere.core.dashboard;

import com.citisphere.core.security.CurrentUser;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for Dashboard: reads the request, calls DashboardService, returns its result. No business rules here. */
@RestController
@RequestMapping("/dashboard")
public class DashboardController {

    private final DashboardService service;

    public DashboardController(DashboardService service) {
        this.service = service;
    }

    @GetMapping("/work-items")
    public Map<String, Object> workItems() {
        return service.workItems(CurrentUser.require());
    }

    @GetMapping
    public Map<String, Object> summary() {
        return service.summary(CurrentUser.require());
    }
}
