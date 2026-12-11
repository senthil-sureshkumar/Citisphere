package com.citisphere.core.subscriptions;

import com.citisphere.core.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for Subscriptions: reads the request, calls SubscriptionsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/subscriptions")
public class SubscriptionsController {

    private final SubscriptionsService service;

    public SubscriptionsController(SubscriptionsService service) {
        this.service = service;
    }

    @GetMapping("/plans")
    public List<Map<String, Object>> plans() {
        return service.plans();
    }

    @GetMapping("/current")
    public Map<String, Object> current() {
        return service.current(CurrentUser.require());
    }
}
