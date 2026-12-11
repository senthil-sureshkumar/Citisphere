package com.citisphere.core.emaildelivery;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for EmailDelivery: reads the request, calls EmailDeliveryService, returns its result. No business rules here. */
@RestController
@RequestMapping("/email-delivery")
public class EmailDeliveryController {

    private final EmailDeliveryService service;

    public EmailDeliveryController(EmailDeliveryService service) {
        this.service = service;
    }

    @GetMapping("/summary")
    public Map<String, Object> summary() {
        return service.summary();
    }

    @PostMapping("/{id}/retry")
    public Map<String, Object> retry(@PathVariable String id) {
        return service.retry(id);
    }
}
