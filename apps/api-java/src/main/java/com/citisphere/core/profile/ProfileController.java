package com.citisphere.core.profile;

import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** HTTP routes for profile. */
@RestController
public class ProfileController {

    private final ProfileService service;

    public ProfileController(ProfileService service) {
        this.service = service;
    }

    @GetMapping("/profile/me")
    public Map<String, Object> profile() {
        return service.profile(CurrentUser.require());
    }

    @GetMapping("/activity/me")
    public List<Map<String, Object>> personalActivity() {
        return service.personalActivity(CurrentUser.require());
    }

    @GetMapping("/profile/photo")
    public ResponseEntity<byte[]> myPhoto() {
        return service.myPhoto(CurrentUser.require());
    }

    @GetMapping("/profile/photo/{employeeId}")
    public ResponseEntity<byte[]> photo(@PathVariable String employeeId) {
        return service.photo(employeeId);
    }

    @PutMapping("/profile/photo")
    public Map<String, Object> updatePhoto(@RequestBody JsonNode json) {
        return service.updatePhoto(CurrentUser.require(), json);
    }

    @DeleteMapping("/profile/photo")
    public Map<String, Object> deletePhoto() {
        return service.deletePhoto(CurrentUser.require());
    }
}
