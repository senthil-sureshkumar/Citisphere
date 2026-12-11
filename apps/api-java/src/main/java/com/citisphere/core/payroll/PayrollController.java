package com.citisphere.core.payroll;

import com.citisphere.core.access.Access;
import com.citisphere.core.common.Body;
import com.citisphere.core.domain.RoleCode;
import com.citisphere.core.security.AuthContext;
import com.citisphere.core.security.CurrentUser;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/payroll")
public class PayrollController {

    private final PayrollService payroll;

    public PayrollController(PayrollService payroll) {
        this.payroll = payroll;
    }

    private static AuthContext as(RoleCode... roles) {
        AuthContext auth = CurrentUser.require();
        Access.requireRole(auth, roles);
        return auth;
    }

    @GetMapping("/me")
    public List<Map<String, Object>> me() {
        return payroll.me(CurrentUser.require());
    }

    @GetMapping("/runs")
    public List<Map<String, Object>> runs() {
        return payroll.runs(as(RoleCode.HR, RoleCode.EXECUTIVE));
    }

    @GetMapping("/runs/{id}")
    public Map<String, Object> run(@PathVariable String id) {
        return payroll.run(as(RoleCode.HR, RoleCode.EXECUTIVE), id);
    }

    @PostMapping("/estimate")
    public Map<String, Object> estimate(@RequestBody JsonNode body) {
        return payroll.estimate(as(RoleCode.HR), Body.of(body));
    }

    @PostMapping("/runs")
    public Map<String, Object> create(@RequestBody JsonNode body) {
        return payroll.create(as(RoleCode.HR), Body.of(body));
    }

    @PatchMapping("/runs/{id}/status")
    public Map<String, Object> updateStatus(@PathVariable String id, @RequestBody JsonNode body) {
        return payroll.updateStatus(as(RoleCode.HR, RoleCode.EXECUTIVE), id, Body.of(body));
    }
}
