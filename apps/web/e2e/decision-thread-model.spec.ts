import { expect, test } from '@playwright/test';
import {
  deriveThreadStages,
  groupSummaries,
  type PlanSummary,
  type PlanTrace,
  type StageId,
  type StageState,
} from '../app/ledger/decision-thread-model';

const plan: PlanSummary = {
  id: 'plan-1',
  name: 'Engineering expansion',
  status: 'APPROVED',
  approvalState: 'APPROVED',
  workforceGap: 2,
  planningPeriodStart: '2026-07-01',
  planningPeriodEnd: '2026-12-31',
  department: { id: 'dept-1', name: 'Engineering' },
};

const trace: PlanTrace = {
  evidence: {
    baselineDate: '2026-06-30',
    baselineHeadcount: 5,
    insights: [
      { id: 'i1', type: 'HEADCOUNT_DECLINE', severity: 'HIGH', status: 'OPEN', explanation: 'Headcount fell.' },
    ],
    unlinkedReason: null,
  },
  scenario: { name: 'Backfill plus one', version: 2 },
  decision: { approvalState: 'APPROVED', decidedAt: '2026-07-05T00:00:00Z', reason: 'Fits budget', decidedBy: 'elena' },
  demand: { id: 'd1', status: 'OPEN', requiredHeadcount: 2 },
  opening: { id: 'o1', title: 'Software Engineer', headcount: 2, status: 'OPEN' },
  hiring: { plannedHires: 2, filled: 1, reservedByOffers: 1, unfilled: 1, daysFromDecisionToLastHire: 30 },
  outcome: {
    status: 'IN_PROGRESS',
    measuredOn: '2026-11-12',
    periodEnd: '2026-12-31',
    reviewDue: false,
    targetHeadcount: 7,
    baselineHeadcount: 5,
    actualHeadcount: 6,
    remainingGap: 1,
    explanation: '',
  },
};

const states = (stages: ReturnType<typeof deriveThreadStages>) =>
  Object.fromEntries(stages.map((stage) => [stage.id, stage.state])) as Record<StageId, StageState>;

test.describe('deriveThreadStages', () => {
  test('always returns the nine stages in order', () => {
    expect(deriveThreadStages(plan, trace).map((stage) => stage.id)).toEqual([
      'evidence',
      'insight',
      'scenario',
      'plan',
      'approval',
      'demand',
      'opening',
      'hire',
      'outcome',
    ]);
  });

  test('marks an approved plan with hiring under way', () => {
    expect(states(deriveThreadStages(plan, trace))).toEqual({
      evidence: 'completed',
      insight: 'completed',
      scenario: 'completed',
      plan: 'completed',
      approval: 'completed',
      demand: 'completed',
      opening: 'completed',
      hire: 'pending',
      outcome: 'pending',
    });
  });

  test('shows an unrecorded insight as unlinked, with the reason from the API, not as completed or pending', () => {
    const unlinked = {
      ...trace,
      evidence: { ...trace.evidence, insights: [], unlinkedReason: 'No insight was recorded.' },
    };
    const insight = deriveThreadStages(plan, unlinked)[1]!;
    expect(insight.state).toBe('unlinked');
    expect(insight.note).toBe('No insight was recorded.');
  });

  test('shows recorded insights that cannot be loaded as unavailable, not unlinked', () => {
    const missing = { ...trace, evidence: { ...trace.evidence, insights: [], unlinkedReason: null } };
    expect(deriveThreadStages(plan, missing)[1]!.state).toBe('unavailable');
  });

  test('shows a missing scenario as unlinked', () => {
    expect(deriveThreadStages(plan, { ...trace, scenario: null })[2]!.state).toBe('unlinked');
  });

  test('keeps a draft plan waiting at the plan stage, with later steps pending', () => {
    const draft: PlanSummary = { ...plan, status: 'DRAFT', approvalState: 'NOT_SUBMITTED' };
    const draftTrace: PlanTrace = {
      ...trace,
      decision: { approvalState: 'NOT_SUBMITTED', decidedAt: null, reason: null, decidedBy: null },
      demand: null,
      opening: null,
      outcome: { ...trace.outcome, status: 'NOT_APPROVED' },
    };
    expect(states(deriveThreadStages(draft, draftTrace))).toMatchObject({
      plan: 'pending',
      approval: 'pending',
      demand: 'pending',
      opening: 'pending',
      hire: 'pending',
      outcome: 'pending',
    });
  });

  test('blocks approval when the viewer may reject but not approve (they wrote the plan)', () => {
    const submitted: PlanSummary = {
      ...plan,
      status: 'SUBMITTED',
      approvalState: 'PENDING',
      decisionEligibility: { canApprove: false, canReject: true, reason: 'You cannot approve your own plan' },
    };
    const pending: PlanTrace = {
      ...trace,
      decision: { approvalState: 'PENDING', decidedAt: null, reason: null, decidedBy: null },
      demand: null,
      opening: null,
      outcome: { ...trace.outcome, status: 'NOT_APPROVED' },
    };
    const approval = deriveThreadStages(submitted, pending)[4]!;
    expect(approval.state).toBe('blocked');
    expect(approval.note).toBe('You cannot approve your own plan');
  });

  test('treats a submitted plan the viewer has no authority over as pending, not blocked', () => {
    const submitted: PlanSummary = {
      ...plan,
      status: 'SUBMITTED',
      approvalState: 'PENDING',
      decisionEligibility: {
        canApprove: false,
        canReject: false,
        reason: 'An Executive with scope over this plan decides it',
      },
    };
    const pending: PlanTrace = { ...trace, decision: { ...trace.decision, approvalState: 'PENDING' } };
    expect(deriveThreadStages(submitted, pending)[4]!.state).toBe('pending');
  });

  test('makes every stage after a rejection unavailable instead of pending', () => {
    const rejected: PlanSummary = { ...plan, status: 'REJECTED', approvalState: 'REJECTED' };
    const rejectedTrace: PlanTrace = {
      ...trace,
      decision: { ...trace.decision, approvalState: 'REJECTED', reason: 'Not now' },
      demand: null,
      opening: null,
      outcome: { ...trace.outcome, status: 'NOT_APPROVED' },
    };
    expect(states(deriveThreadStages(rejected, rejectedTrace))).toMatchObject({
      approval: 'completed',
      demand: 'unavailable',
      opening: 'unavailable',
      hire: 'unavailable',
      outcome: 'unavailable',
    });
  });

  test('treats a plan with no positive gap as needing no hiring', () => {
    const noGap: PlanSummary = { ...plan, workforceGap: 0 };
    const noGapTrace: PlanTrace = { ...trace, demand: null, opening: null };
    expect(states(deriveThreadStages(noGap, noGapTrace))).toMatchObject({
      demand: 'unavailable',
      opening: 'unavailable',
      hire: 'unavailable',
    });
  });

  test('reports an outcome the history cannot support as unavailable, with the API explanation', () => {
    const unverified: PlanTrace = {
      ...trace,
      outcome: {
        ...trace.outcome,
        status: 'UNVERIFIED',
        actualHeadcount: null,
        explanation: 'History does not cover this date.',
      },
    };
    const outcome = deriveThreadStages(plan, unverified)[8]!;
    expect(outcome.state).toBe('unavailable');
    expect(outcome.note).toBe('History does not cover this date.');
  });

  test('flags a completed plan period that ended with the gap remaining', () => {
    const missed: PlanTrace = { ...trace, outcome: { ...trace.outcome, status: 'GAP_REMAINING', actualHeadcount: 6 } };
    const outcome = deriveThreadStages(plan, missed)[8]!;
    expect(outcome.state).toBe('completed');
    expect(outcome.attention).toBe(true);
  });

  test('completes the hire stage only when every planned seat is filled', () => {
    const filled: PlanTrace = { ...trace, hiring: { ...trace.hiring, filled: 2, unfilled: 0 } };
    expect(deriveThreadStages(plan, filled)[7]!.state).toBe('completed');
  });
});

test.describe('stage readouts', () => {
  test('give evidence, hire and outcome their reported figures', () => {
    const stages = deriveThreadStages(plan, trace);
    expect(stages[0]!.readout).toEqual([{ label: 'Baseline headcount', value: '5' }]);
    expect(stages[7]!.readout?.map((entry) => entry.label)).toEqual(['Planned', 'Filled', 'Reserved by offers']);
    expect(stages[8]!.readout).toEqual([
      { label: 'Baseline', value: '5' },
      { label: 'Target', value: '7' },
      { label: 'Actual', value: '6' },
    ]);
  });

  test('leave out an actual figure the API did not report', () => {
    const unverified: PlanTrace = {
      ...trace,
      outcome: { ...trace.outcome, status: 'UNVERIFIED', actualHeadcount: null },
    };
    expect(deriveThreadStages(plan, unverified)[8]!.readout).toBeUndefined();
  });
});

test.describe('stage confidence', () => {
  test('marks a measured outcome as verified with its as-of date, from the API figures alone', () => {
    const outcome = deriveThreadStages(plan, trace)[8]!;
    expect(outcome.confidence?.state).toBe('verified');
    expect(outcome.confidence?.detail).toContain('12 Nov 2026');
  });

  test('marks an outcome the history cannot support as unavailable, and gives other stages no confidence claim', () => {
    const unverified: PlanTrace = {
      ...trace,
      outcome: { ...trace.outcome, status: 'UNVERIFIED', actualHeadcount: null },
    };
    const stages = deriveThreadStages(plan, unverified);
    expect(stages[8]!.confidence?.state).toBe('unavailable');
    expect(stages.slice(0, 8).every((stage) => stage.confidence === undefined)).toBe(true);
  });

  test('claims no confidence for an outcome that has not been measured', () => {
    const notApproved: PlanTrace = {
      ...trace,
      outcome: { ...trace.outcome, status: 'NOT_APPROVED', actualHeadcount: null },
    };
    expect(deriveThreadStages(plan, notApproved)[8]!.confidence).toBeUndefined();
  });
});

test.describe('groupSummaries', () => {
  test('counts completed stages per group from the states alone', () => {
    const summary = Object.fromEntries(groupSummaries(deriveThreadStages(plan, trace)).map((g) => [g.label, g.text]));
    expect(summary).toEqual({
      Why: '2 of 2 complete',
      Decision: '3 of 3 complete',
      Execution: '2 of 3 complete',
      Result: 'Pending',
    });
  });
});
