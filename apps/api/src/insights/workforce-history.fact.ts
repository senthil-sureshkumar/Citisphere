import type { EmployeeStatus, WorkforceHistoryEventType } from '../generated/prisma/enums';

type FactState = {
  id: string;
  organizationId: string;
  status: EmployeeStatus;
  departmentId: string | null;
  teamId: string | null;
  department?: { name: string } | null;
  team?: { name: string } | null;
};

export function isActiveWorkforceStatus(status: EmployeeStatus) {
  return status === 'ACTIVE' || status === 'LEAVE_OF_ABSENCE';
}

export function workforceFactData(input: {
  employee: FactState;
  previous?: FactState | null;
  eventType: WorkforceHistoryEventType;
  effectiveAt: Date;
  source: string;
  sourceKey: string;
  recordedByUserId?: string | null;
}) {
  return {
    organizationId: input.employee.organizationId,
    employeeId: input.employee.id,
    eventType: input.eventType,
    status: input.employee.status,
    active: isActiveWorkforceStatus(input.employee.status),
    departmentId: input.employee.departmentId,
    departmentName: input.employee.department?.name ?? null,
    teamId: input.employee.teamId,
    teamName: input.employee.team?.name ?? null,
    previousStatus: input.previous?.status ?? null,
    previousDepartmentId: input.previous?.departmentId ?? null,
    previousDepartmentName: input.previous?.department?.name ?? null,
    previousTeamId: input.previous?.teamId ?? null,
    previousTeamName: input.previous?.team?.name ?? null,
    effectiveAt: input.effectiveAt,
    source: input.source,
    sourceKey: input.sourceKey,
    recordedByUserId: input.recordedByUserId ?? null,
  };
}
