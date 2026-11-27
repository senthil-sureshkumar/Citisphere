import { apiGet, type ApiDashboard } from '../api';
import { loadOrganizationName } from './organization';

export type Responsibility = NonNullable<ApiDashboard['responsibility']>;
export type PlanRow = {
  id: string;
  name: string;
  status: string;
  department?: { id: string; name: string } | null;
  workforceGap?: number;
  /** What the API says about the signed-in person deciding this plan; absent means it was not reported. */
  decisionEligibility?: { canApprove: boolean; canReject: boolean; reason: string | null };
};

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';
export type Insight = {
  id: string;
  type: string;
  severity: Severity;
  status: 'OPEN' | 'RESOLVED';
  explanation: string;
  evidence: {
    rule: string;
    window: { from: string; to: string };
    metrics: Record<string, number | string | boolean>;
    references: Array<{ type: string; id: string }>;
  };
  detectedAt: string;
};

export type HeadcountHistory = {
  range: { complete: boolean; coverageFrom: string | null };
  points: Array<{ date: string; headcount: number }>;
};

/** One request's outcome. A failure is kept as a failure so the screen can say so instead of showing a zero. */
export type Loaded<T> = { status: 'ready'; value: T } | { status: 'failed'; message: string };

export type HrOverview = {
  responsibility: Loaded<Responsibility>;
  plans: Loaded<PlanRow[]>;
  insights: Loaded<Insight[]>;
  history: Loaded<HeadcountHistory>;
  firstName: string | null;
  organizationName: string | null;
};

async function settle<T>(request: Promise<T>): Promise<Loaded<T>> {
  try {
    return { status: 'ready', value: await request };
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'Request failed' };
  }
}

/** Loads everything the HR overview shows. Only the greeting details are optional; each other part reports its own failure. */
export async function loadHrOverview(): Promise<HrOverview> {
  const [dashboard, plans, insights, history, me, organizationName] = await Promise.all([
    settle(apiGet<ApiDashboard>('/dashboard?workspace=HR')),
    settle(apiGet<PlanRow[]>('/workforce-plans')),
    settle(apiGet<{ insights: Insight[] }>('/insights/explainable')),
    settle(apiGet<HeadcountHistory>('/insights/history/headcount')),
    settle(apiGet<{ employee: { firstName: string } }>('/me')),
    loadOrganizationName(),
  ]);
  const responsibility: Loaded<Responsibility> =
    dashboard.status === 'ready'
      ? dashboard.value.responsibility
        ? { status: 'ready', value: dashboard.value.responsibility }
        : { status: 'failed', message: 'No HR summary was returned.' }
      : dashboard;
  return {
    responsibility,
    plans,
    insights: insights.status === 'ready' ? { status: 'ready', value: insights.value.insights } : insights,
    history,
    firstName: me.status === 'ready' ? (me.value.employee?.firstName ?? null) : null,
    organizationName,
  };
}
