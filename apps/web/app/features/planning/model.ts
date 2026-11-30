export type PlanStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type Plan = {
  id: string;
  organizationId: string;
  departmentId: string | null;
  department: { id: string; name: string } | null;
  selectedScenarioId: string | null;
  selectedScenario: { id: string; name: string; version: number; status?: string } | null;
  name: string;
  description: string | null;
  planningPeriodStart: string;
  planningPeriodEnd: string;
  baselineDate: string;
  currentHeadcount: number;
  targetHeadcount: number;
  requiredChange: number;
  workforceGap: number;
  departmentAllocation: Record<string, unknown> | null;
  teamAllocation: null;
  ownerUserId: string;
  owner: { id: string; email: string; employee?: { firstName: string; lastName: string } | null };
  status: PlanStatus;
  approvalState: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  decisionReason: string | null;
  decisionAt: string | null;
  createdAt: string;
  updatedAt: string;
  decisionEligibility?: { canApprove: boolean; canReject: boolean; reason: string | null };
  auditHistory?: Array<{
    id: string;
    action: string;
    reason: string | null;
    createdAt: string;
    actor: { email: string } | null;
  }>;
  recruitmentDemand: {
    id: string;
    requiredHeadcount: number;
    status: 'OPEN' | 'FULFILLED' | 'CANCELLED';
    createdAt: string;
    jobOpening: { id: string; title: string; headcount: number; status: string } | null;
  } | null;
};
export type PlanTrace = {
  evidence: {
    baselineDate: string;
    baselineHeadcount: number;
    insights: Array<{ id: string; type: string; severity: string; status: string; explanation: string }>;
    unlinkedReason: string | null;
  };
  scenario: { name: string; version: number } | null;
  decision: { approvalState: string; decidedAt: string | null; reason: string | null; decidedBy: string | null };
  demand: { status: string; requiredHeadcount: number } | null;
  opening: { title: string; headcount: number; status: string } | null;
  hiring: {
    plannedHires: number;
    filled: number;
    reservedByOffers: number;
    unfilled: number;
    daysFromDecisionToLastHire: number | null;
  };
  outcome: {
    status: 'NOT_APPROVED' | 'UNVERIFIED' | 'TARGET_MET' | 'GAP_REMAINING' | 'IN_PROGRESS';
    measuredOn: string;
    reviewDue: boolean;
    targetHeadcount: number;
    baselineHeadcount: number;
    actualHeadcount: number | null;
    remainingGap: number | null;
    explanation: string;
  };
};
export const outcomeLabels: Record<PlanTrace['outcome']['status'], string> = {
  NOT_APPROVED: 'Not approved',
  UNVERIFIED: 'Cannot be verified',
  TARGET_MET: 'Target reached',
  GAP_REMAINING: 'Gap remains after the plan period',
  IN_PROGRESS: 'In progress',
};
export type PlanOptions = {
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  departments: Array<{ id: string; name: string }>;
  scenarios: Array<{
    id: string;
    name: string;
    version: number;
    departmentId: string | null;
    baselineTo: string;
    result: { baselineHeadcount: number; workforceTarget: number; workforceGap: number };
    department: { id: string; name: string } | null;
  }>;
  owners: Array<{
    id: string;
    email: string;
    employee: { firstName: string; lastName: string } | null;
  }>;
};

export const today = () => new Date().toISOString().slice(0, 10);
export const addMonths = (date: string, months: number) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 10);
};
export const ownerName = (owner: Plan['owner'] | PlanOptions['owners'][number]) =>
  owner.employee ? `${owner.employee.firstName} ${owner.employee.lastName}` : owner.email;
export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
export const gapTone = (value: number) => (value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral');
