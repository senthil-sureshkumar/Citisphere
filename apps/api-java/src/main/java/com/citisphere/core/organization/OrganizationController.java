package com.citisphere.core.organization;

import com.citisphere.core.domain.Department;
import com.citisphere.core.domain.Location;
import com.citisphere.core.domain.Organization;
import com.citisphere.core.domain.Team;
import com.citisphere.core.organization.OrganizationRequests.*;
import com.citisphere.core.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/organization")
public class OrganizationController {

    private final OrganizationService service;

    public OrganizationController(OrganizationService service) {
        this.service = service;
    }

    @GetMapping("/settings")
    public Map<String, Object> settings() {
        return service.settings(CurrentUser.require());
    }

    @GetMapping("/branding")
    public Map<String, Object> branding() {
        return service.branding(CurrentUser.require());
    }

    @PatchMapping("/settings")
    public Organization updateSettings(@Valid @RequestBody UpdateSettings in) {
        return service.updateSettings(CurrentUser.require(), in);
    }

    @GetMapping("/departments")
    public List<Map<String, Object>> departments() {
        return service.departments(CurrentUser.require());
    }

    @PostMapping("/departments")
    public Department createDepartment(@Valid @RequestBody CreateDepartment in) {
        return service.createDepartment(CurrentUser.require(), in);
    }

    @PatchMapping("/departments/{id}")
    public Department updateDepartment(@PathVariable String id, @Valid @RequestBody UpdateDepartment in) {
        return service.updateDepartment(CurrentUser.require(), id, in);
    }

    @DeleteMapping("/departments/{id}")
    public Map<String, Object> deleteDepartment(@PathVariable String id) {
        return service.deleteDepartment(CurrentUser.require(), id);
    }

    @GetMapping("/locations")
    public List<Map<String, Object>> locations() {
        return service.locations(CurrentUser.require());
    }

    @PostMapping("/locations")
    public Location createLocation(@Valid @RequestBody CreateLocation in) {
        return service.createLocation(CurrentUser.require(), in);
    }

    @PatchMapping("/locations/{id}")
    public Location updateLocation(@PathVariable String id, @Valid @RequestBody UpdateLocation in) {
        return service.updateLocation(CurrentUser.require(), id, in);
    }

    @DeleteMapping("/locations/{id}")
    public Map<String, Object> deleteLocation(@PathVariable String id) {
        return service.deleteLocation(CurrentUser.require(), id);
    }

    @GetMapping("/teams")
    public List<Map<String, Object>> teams() {
        return service.teams(CurrentUser.require());
    }

    @PostMapping("/teams")
    public Team createTeam(@Valid @RequestBody CreateTeam in) {
        return service.createTeam(CurrentUser.require(), in);
    }

    @PatchMapping("/teams/{id}")
    public Team updateTeam(@PathVariable String id, @Valid @RequestBody UpdateTeam in) {
        return service.updateTeam(CurrentUser.require(), id, in);
    }

    @DeleteMapping("/teams/{id}")
    public Map<String, Object> deleteTeam(@PathVariable String id) {
        return service.deleteTeam(CurrentUser.require(), id);
    }
}
