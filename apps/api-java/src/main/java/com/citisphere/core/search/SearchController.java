package com.citisphere.core.search;

import com.citisphere.core.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** HTTP routes for Search: reads the request, calls SearchService, returns its result. No business rules here. */
@RestController
@RequestMapping("/search")
public class SearchController {

    private final SearchService service;

    public SearchController(SearchService service) {
        this.service = service;
    }

    @GetMapping
    public List<Map<String, Object>> search(@RequestParam(name = "q", defaultValue = "") String raw) {
        return service.search(CurrentUser.require(), raw);
    }
}
