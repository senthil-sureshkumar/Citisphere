package com.citisphere.core.notifications;

import com.citisphere.core.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for Notifications: reads the request, calls NotificationsService, returns its result. No business rules here. */
@RestController
@RequestMapping("/notifications")
public class NotificationsController {

    private final NotificationsService service;

    public NotificationsController(NotificationsService service) {
        this.service = service;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return service.list(CurrentUser.require());
    }

    @PatchMapping("/read-all")
    public Map<String, Object> readAll() {
        return service.readAll(CurrentUser.require());
    }

    @PatchMapping("/{id}/read")
    public Map<String, Object> read(@PathVariable String id) {
        return service.read(CurrentUser.require(), id);
    }
}
