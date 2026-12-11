package com.citisphere.core.people;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Body;
import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
public class PeopleController {

    private final PeopleService people;
    private final InvitationService invitations;

    public PeopleController(PeopleService people, InvitationService invitations) {
        this.people = people;
        this.invitations = invitations;
    }

    private static AuthContext hr() {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, RoleCode.HR);
        return auth;
    }

    @GetMapping("/people/departments")
    public List<Map<String, Object>> departments() {
        return people.departments(CurrentUser.require());
    }

    @GetMapping("/people")
    public List<Map<String, Object>> list() {
        return people.list(CurrentUser.require());
    }

    @GetMapping("/people/{id}")
    public Map<String, Object> detail(@PathVariable String id) {
        return people.detail(CurrentUser.require(), id);
    }

    @PostMapping("/people")
    public Map<String, Object> create(@RequestBody JsonNode body) {
        return invitations.createPerson(hr(), Body.of(body));
    }

    @PatchMapping("/people/{id}")
    public Employee update(@PathVariable String id, @RequestBody JsonNode body) {
        return people.update(hr(), id, Body.of(body));
    }

    @PutMapping("/people/{id}/contact")
    public Employee updateContact(@PathVariable String id, @RequestBody JsonNode body) {
        return people.updateContact(CurrentUser.require(), id, Body.of(body));
    }

    @PutMapping("/people/{id}/statutory")
    public Map<String, Object> updateStatutory(@PathVariable String id, @RequestBody JsonNode body) {
        return people.updateStatutory(hr(), id, Body.of(body));
    }

    @GetMapping("/invitations")
    public List<Map<String, Object>> listInvitations() {
        return invitations.listInvitations(hr());
    }

    @PostMapping("/invitations")
    public Map<String, Object> createInvitation(@RequestBody JsonNode body) {
        return invitations.createInvitation(hr(), Body.of(body));
    }

    @PostMapping("/invitations/import/preview")
    public Map<String, Object> previewImport(@RequestBody JsonNode body) {
        return invitations.previewInvitations(hr(), Body.of(body).req("csv", 100_000));
    }

    @PostMapping("/invitations/import")
    public Map<String, Object> importCsv(@RequestBody JsonNode body) {
        return invitations.importInvitations(hr(), Body.of(body).req("csv", 100_000));
    }

    @GetMapping("/invitations/users/access")
    public List<Map<String, Object>> access() {
        return invitations.listUserAccess(hr());
    }

    @PutMapping("/invitations/users/{userId}/access")
    public Map<String, Object> updateAccess(@PathVariable String userId, @RequestBody JsonNode body) {
        return invitations.updateUserAccess(hr(), userId, Body.of(body));
    }

    @PostMapping("/invitations/{id}/resend")
    public Map<String, Object> resend(@PathVariable String id) {
        return invitations.resendInvitation(hr(), id);
    }

    @DeleteMapping("/invitations/{id}")
    public Map<String, Object> revoke(@PathVariable String id) {
        return invitations.revokeInvitation(hr(), id);
    }
}
