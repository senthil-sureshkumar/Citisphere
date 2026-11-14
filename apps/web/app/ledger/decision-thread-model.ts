import type { ConfidenceState } from './data-confidence';

/**
 * Turns one workforce plan and its `GET /workforce-plans/:id/trace` response into the nine stages of the
 * Decision Thread. It only reads what the API returned: a stage with no recorded source is `unlinked`, and an
 * outcome the history cannot support is `unavailable`. Nothing here infers a relationship that is not stored.
 */

export type PlanStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type ApprovalState = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type OutcomeStatus = 'NOT_APPROVED' | 'UNVERIFIED' | 'IN_PROGRESS' | 'TARGET_MET' | 'GAP_REMAINING';

export type PlanSummary = {
  id: string;
  name: string;
  status: PlanStatus;
  approvalState: ApprovalState;
  workforceGap: number;
  planningPeriodStart: string;
  planningPeriodEnd: string;
  department: { id: string; name: string } | null;
  decisionEligibility?: { canApprove: boolean; canReject: boolean; reason: string | null };
};

export type PlanTrace = {
  evidence: {
    baselineDate: string;
    baselineHeadcount: number;
    insights: Array<{ id: string; type: string; severity: string; status: string; explanation: string }>;
    unlinkedReason: string | null;
  };
  scenario: { name: string; version: number } | null;
  decision: {
    approvalState: ApprovalState;
    decidedAt: string | null;
    reason: string | null;
    decidedBy: string | null;
  };
  demand: { id: string; status: 'OPEN' | 'FULFILLED' | 'CANCELLED'; requiredHeadcount: number } | null;
  opening: { id: string; title: string; headcount: number; status: string } | null;
  hiring: {
    plannedHires: number;
    filled: number;
    reservedByOffers: number;
    unfilled: number;
    daysFromDecisionToLastHire: number | null;
  };
  outcome: {
    status: OutcomeStatus;
    measuredOn: string;
    periodEnd: string;
    reviewDue: boolean;
    targetHeadcount: number;
    baselineHeadcount: number;
    actualHeadcount: number | null;
    remainingGap: number | null;
    explanation: string;
  };
};

/**
 * completed:   the step has happened and its record exists
 * pending:     the step is still expected
 * blocked:     the step cannot go ahead for a stated reason
 * unavailable: the step does not apply, or the data cannot answer yet
 * unlinked:    the stage should have a source, and none was recorded
 */
export type StageState = 'completed' | 'pending' | 'blocked' | 'unavailable' | 'unlinked';

export type StageId =
  'evidence' | 'insight' | 'scenario' | 'plan' | 'approval' | 'demand' | 'opening' | 'hire' | 'outcome';

export type ThreadStage = {
  id: StageId;
  label: string;
  state: StageState;
  /** One line for the ledger row. */
  summary: string;
  /** Why the state is what it is, when the summary alone does not say. */
  note?: string;
  /** A completed stage whose result needs attention, for example a gap that remains after the period. */
  attention?: boolean;
  /** Figures the API reported for this stage; a value the API did not report is left out, never filled in. */
  readout?: Array<{ label: string; value: string }>;
  /** How far the figures in this stage can be trusted, set only from what the API reported. */
  confidence?: { state: ConfidenceState; detail: string };
};

const plural = (count: number, singular: string) => `${count} ${singular}${count === 1 ? '' : 's'}`;

const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function deriveThreadStages(plan: PlanSummary, trace: PlanTrace): ThreadStage[] {
  const { evidence, decision, opening } = trace;
  const approved = decision.approvalState === 'APPROVED';
  const closed = decision.approvalState === 'REJECTED' || plan.status === 'ARCHIVED';
  const noGap = plan.workforceGap <= 0;

  const insight = insightStage(evidence);

  const scenario: ThreadStage = trace.scenario
    ? {
        id: 'scenario',
        label: 'Scenario',
        state: 'completed',
        summary: `${trace.scenario.name}, version ${trace.scenario.version}`,
      }
    : {
        id: 'scenario',
        label: 'Scenario',
        state: 'unlinked',
        summary: 'No scenario is linked to this plan',
      };

  const planStage: ThreadStage =
    plan.status === 'DRAFT'
      ? { id: 'plan', label: 'Workforce plan', state: 'pending', summary: 'Draft, not yet submitted for a decision' }
      : {
          id: 'plan',
          label: 'Workforce plan',
          state: 'completed',
          summary: `${plan.name}, ${dateLabel(plan.planningPeriodStart)} to ${dateLabel(plan.planningPeriodEnd)}`,
        };

  return [
    {
      id: 'evidence',
      label: 'Evidence',
      state: 'completed',
      summary: `Baseline recorded on ${dateLabel(evidence.baselineDate)}`,
      readout: [{ label: 'Baseline headcount', value: String(evidence.baselineHeadcount) }],
    },
    insight,
    scenario,
    planStage,
    approvalStage(plan, trace),
    demandStage(trace, approved, closed, noGap),
    openingStage(trace, closed, noGap),
    hireStage(trace, Boolean(opening), closed, noGap),
    outcomeStage(plan, trace, closed),
  ];
}

function insightStage(evidence: PlanTrace['evidence']): ThreadStage {
  const base = { id: 'insight', label: 'Insight' } as const;
  if (evidence.insights.length)
    return {
      ...base,
      state: 'completed',
      summary: `${plural(evidence.insights.length, 'insight')} recorded when the plan was created`,
      note: evidence.insights[0]!.explanation,
    };
  // The API only reports a reason when no insight was recorded. Without one, insights were recorded but cannot be
  // shown: that is a missing source, not a missing link.
  if (evidence.unlinkedReason)
    return { ...base, state: 'unlinked', summary: 'No insight is linked to this plan', note: evidence.unlinkedReason };
  return {
    ...base,
    state: 'unavailable',
    summary: 'Insights were recorded on this plan but cannot be shown',
    note: 'They may have been removed, or they are outside your access.',
  };
}

function approvalStage(p: PlanSummary, t: PlanTrace): ThreadStage {
  const base = { id: 'approval', label: 'Approval' } as const;
  const { decidedBy, decidedAt, reason } = t.decision;
  if (t.decision.approvalState === 'APPROVED' || t.decision.approvalState === 'REJECTED') {
    const verb = t.decision.approvalState === 'APPROVED' ? 'Approved' : 'Rejected';
    return {
      ...base,
      state: 'completed',
      summary: `${verb}${decidedBy ? ` by ${decidedBy}` : ''}${decidedAt ? ` on ${dateLabel(decidedAt)}` : ''}`,
      note: reason ?? undefined,
    };
  }
  if (p.status === 'ARCHIVED') return { ...base, state: 'unavailable', summary: 'The plan was archived undecided' };
  if (p.status === 'DRAFT') return { ...base, state: 'pending', summary: 'Waiting for the plan to be submitted' };
  const eligibility = p.decisionEligibility;
  if (eligibility && !eligibility.canApprove && eligibility.canReject)
    return {
      ...base,
      state: 'blocked',
      summary: 'You cannot approve this plan',
      note: eligibility.reason ?? undefined,
    };
  return {
    ...base,
    state: 'pending',
    summary: 'Waiting for an executive decision',
    note: eligibility?.reason ?? undefined,
  };
}

function demandStage(trace: PlanTrace, approved: boolean, closed: boolean, noGap: boolean): ThreadStage {
  const base = { id: 'demand', label: 'Recruitment demand' } as const;
  const { demand } = trace;
  if (demand?.status === 'CANCELLED')
    return { ...base, state: 'unavailable', summary: 'The recruitment demand was cancelled' };
  if (demand)
    return {
      ...base,
      state: 'completed',
      summary: `${plural(demand.requiredHeadcount, 'position')} required, ${demand.status.toLowerCase()}`,
    };
  if (closed) return { ...base, state: 'unavailable', summary: 'Not applicable to a rejected or archived plan' };
  if (noGap) return { ...base, state: 'unavailable', summary: 'The plan has no positive gap, so no hiring is needed' };
  return {
    ...base,
    state: 'pending',
    summary: approved ? 'Approved; recruitment demand not created yet' : 'Created after the plan is approved',
  };
}

function openingStage(trace: PlanTrace, closed: boolean, noGap: boolean): ThreadStage {
  const base = { id: 'opening', label: 'Job opening' } as const;
  const { opening, demand } = trace;
  if (opening)
    return {
      ...base,
      state: 'completed',
      summary: `${opening.title}, ${plural(opening.headcount, 'position')}, ${opening.status.toLowerCase()}`,
    };
  if (closed || demand?.status === 'CANCELLED' || noGap)
    return { ...base, state: 'unavailable', summary: 'Not applicable' };
  return {
    ...base,
    state: 'pending',
    summary: demand ? 'Demand exists; no job opening yet' : 'Created from the recruitment demand',
  };
}

function hireStage(trace: PlanTrace, hasOpening: boolean, closed: boolean, noGap: boolean): ThreadStage {
  const base = { id: 'hire', label: 'Hire' } as const;
  const { hiring } = trace;
  if (!hasOpening) {
    const notApplicable = closed || trace.demand?.status === 'CANCELLED' || noGap;
    return notApplicable
      ? { ...base, state: 'unavailable', summary: 'Not applicable' }
      : { ...base, state: 'pending', summary: 'Starts once a job opening exists' };
  }
  const detail = [
    `${hiring.filled} of ${hiring.plannedHires} filled`,
    hiring.reservedByOffers ? `${hiring.reservedByOffers} reserved by offers` : null,
    hiring.daysFromDecisionToLastHire !== null ? `${hiring.daysFromDecisionToLastHire} days from decision` : null,
  ]
    .filter(Boolean)
    .join(', ');
  const complete = hiring.plannedHires > 0 && hiring.filled >= hiring.plannedHires;
  return {
    ...base,
    state: complete ? 'completed' : 'pending',
    summary: detail,
    readout: [
      { label: 'Planned', value: String(hiring.plannedHires) },
      { label: 'Filled', value: String(hiring.filled) },
      { label: 'Reserved by offers', value: String(hiring.reservedByOffers) },
    ],
  };
}

/** A measured outcome comes from effective-dated workforce facts whose coverage the API has already checked. */
function measured(outcome: PlanTrace['outcome']): ThreadStage['confidence'] {
  return outcome.actualHeadcount === null
    ? undefined
    : { state: 'verified', detail: `as of ${dateLabel(outcome.measuredOn)}, from workforce history` };
}

function outcomeReadout(outcome: PlanTrace['outcome']): ThreadStage['readout'] {
  if (outcome.actualHeadcount === null) return undefined;
  return [
    { label: 'Baseline', value: String(outcome.baselineHeadcount) },
    { label: 'Target', value: String(outcome.targetHeadcount) },
    { label: 'Actual', value: String(outcome.actualHeadcount) },
  ];
}

function outcomeStage(plan: PlanSummary, trace: PlanTrace, closed: boolean): ThreadStage {
  const base = { id: 'outcome', label: 'Outcome' } as const;
  const { outcome } = trace;
  switch (outcome.status) {
    case 'NOT_APPROVED':
      return closed
        ? { ...base, state: 'unavailable', summary: 'Not measured: the plan was not approved' }
        : { ...base, state: 'pending', summary: 'Measured against the target after approval' };
    case 'UNVERIFIED':
      return {
        ...base,
        state: 'unavailable',
        summary: 'Cannot be verified',
        note: outcome.explanation,
        confidence: { state: 'unavailable', detail: 'Workforce history does not cover this date' },
      };
    case 'IN_PROGRESS':
      return {
        ...base,
        state: 'pending',
        summary: `In progress: ${outcome.actualHeadcount} of ${outcome.targetHeadcount} target`,
        confidence: measured(outcome),
        readout: outcomeReadout(outcome),
        note: outcome.reviewDue ? 'The planning period has ended; review the outcome.' : undefined,
      };
    case 'TARGET_MET':
      return {
        ...base,
        state: 'completed',
        summary: `Target reached: ${outcome.actualHeadcount} against a target of ${outcome.targetHeadcount}`,
        confidence: measured(outcome),
        readout: outcomeReadout(outcome),
      };
    case 'GAP_REMAINING':
      return {
        ...base,
        state: 'completed',
        attention: true,
        confidence: measured(outcome),
        readout: outcomeReadout(outcome),
        summary: `Target not reached: ${outcome.actualHeadcount} against a target of ${outcome.targetHeadcount}`,
        note: plan.workforceGap > 0 ? 'The planning period has ended with a gap remaining.' : undefined,
      };
  }
}

export type PhaseId = 'why' | 'decision' | 'execution' | 'result';

export const threadPhases: Array<{ id: PhaseId; label: string; ids: StageId[] }> = [
  { id: 'why', label: 'Why', ids: ['evidence', 'insight'] },
  { id: 'decision', label: 'Decision', ids: ['scenario', 'plan', 'approval'] },
  { id: 'execution', label: 'Execution', ids: ['demand', 'opening', 'hire'] },
  { id: 'result', label: 'Result', ids: ['outcome'] },
];

/** One line per group for the strip above the ledger, counted from the stage states and nothing else. */
export function groupSummaries(stages: ThreadStage[]) {
  return threadPhases.map(({ label, ids }) => {
    const members = stages.filter((stage) => ids.includes(stage.id));
    const completed = members.filter((stage) => stage.state === 'completed').length;
    const text =
      members.length === 1
        ? stateWord(members[0]!.state)
        : `${completed} of ${members.length} complete${members.some((stage) => stage.state === 'blocked') ? ', one blocked' : ''}`;
    return { label, text };
  });
}

const stateWord = (state: StageState) => state[0]!.toUpperCase() + state.slice(1);
