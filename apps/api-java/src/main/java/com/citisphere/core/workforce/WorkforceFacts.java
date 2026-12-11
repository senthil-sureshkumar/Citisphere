package com.citisphere.core.workforce;

import com.citisphere.core.domain.Employee;
import com.citisphere.core.domain.EmployeeStatus;
import com.citisphere.core.domain.EmployeeWorkforceFact;
import com.citisphere.core.domain.WorkforceHistoryEventType;
import com.citisphere.core.repository.EmployeeWorkforceFactRepository;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** One full-state snapshot row per workforce event. */
@Component
public class WorkforceFacts {

    /** The slice of an employee a fact needs, so "previous" can be captured before the update. */
    public record State(String id, String organizationId, EmployeeStatus status, String departmentId,
            String departmentName, String teamId, String teamName) {
        public static State of(Employee e, String departmentName, String teamName) {
            return new State(e.getId(), e.getOrganizationId(), e.getStatus(), e.getDepartmentId(), departmentName,
                    e.getTeamId(), teamName);
        }
    }

    private final EmployeeWorkforceFactRepository facts;

    public WorkforceFacts(EmployeeWorkforceFactRepository facts) {
        this.facts = facts;
    }

    public static boolean isActive(EmployeeStatus status) {
        return status == EmployeeStatus.ACTIVE || status == EmployeeStatus.LEAVE_OF_ABSENCE;
    }

    public EmployeeWorkforceFact record(State employee, State previous, WorkforceHistoryEventType type,
            Instant effectiveAt, String source, String sourceKey, String recordedByUserId) {
        EmployeeWorkforceFact f = new EmployeeWorkforceFact();
        f.setOrganizationId(employee.organizationId());
        f.setEmployeeId(employee.id());
        f.setEventType(type);
        f.setStatus(employee.status());
        f.setActive(isActive(employee.status()));
        f.setDepartmentId(employee.departmentId());
        f.setDepartmentName(employee.departmentName());
        f.setTeamId(employee.teamId());
        f.setTeamName(employee.teamName());
        if (previous != null) {
            f.setPreviousStatus(previous.status());
            f.setPreviousDepartmentId(previous.departmentId());
            f.setPreviousDepartmentName(previous.departmentName());
            f.setPreviousTeamId(previous.teamId());
            f.setPreviousTeamName(previous.teamName());
        }
        f.setEffectiveAt(effectiveAt);
        f.setSource(source);
        f.setSourceKey(sourceKey);
        f.setRecordedByUserId(recordedByUserId);
        return facts.save(f);
    }
}
