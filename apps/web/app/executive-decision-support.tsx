'use client';

import { formatStatus } from './ui-foundation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiGet } from './api';

type WorkforceSummary = {
  generatedAt: string;
  scope: string;
  range: { from: string; to: string; days: number };
  metrics: { headcount: number; active: number; attendanceRecordsInRange: number; leaveRequestsInRange: number };
  trends: {
    attendance: Array<{ date: string; records: number; completed: number }>;
    leave: Array<{ date: string; requests: number; approvedDays: number; pendingDays: number }>;
  };
};
type HistorySeries<T> = { points: T[]; range: { complete: boolean; coverageFrom: string | null }; methodology: string };
type Insight = {
  id: string;
  type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'RESOLVED';
  explanation: string;
  evidence: { rule: string; window: { from: string; to: string }; metrics: Record<string, string | number | boolean> };
  detectedAt: string;
};
type InsightResponse = {
  generatedAt: string;
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  methodology: string;
  insights: Insight[];
};
type Scenario = {
  id: string;
  name: string;
  version: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED' | 'SUPERSEDED';
  department: { name: string } | null;
  updatedAt: string;
  result: {
    baselineHeadcount?: number;
    scenarioHeadcount?: number;
    workforceGap?: number;
    relatedHiringGap?: { relatedInsightIds: string[] };
    explanation?: string[];
  };
};
type RecruitmentDemand = {
  id: string;
  workforcePlanId: string;
  requiredHeadcount: number;
  status: string;
  createdAt: string;
  jobOpening: { title: string; status: string } | null;
};
type Plan = {
  id: string;
  name: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
  approvalState: string;
  workforceGap: number;
  updatedAt: string;
  department: { name: string } | null;
  selectedScenarioId: string | null;
  selectedScenario: { name: string; version: number } | null;
  recruitmentDemand: { id: string; requiredHeadcount: number; status: string; createdAt: string } | null;
};
type DecisionData = {
  workforce: WorkforceSummary;
  headcount: HistorySeries<{ date: string; headcount: number; inactive: number }>;
  joinsExits: HistorySeries<{ date: string; joins: number; exits: number }>;
  insightResponse: InsightResponse;
  scenarios: Scenario[];
  plans: Plan[];
  demands: RecruitmentDemand[];
};

const insightLabels: Record<string, string> = {
  HEADCOUNT_DECLINE: 'Headcount decline',
  INCREASING_EXITS: 'Increasing exits',
  HIGH_LEAVE_ACTIVITY: 'High leave activity',
  DECLINING_ENGAGEMENT: 'Declining engagement',
  LOW_REVIEW_COMPLETION: 'Low review completion',
  HIRING_GAP: 'Hiring pipeline gap',
};

function dateRange() {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 89);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export function ExecutiveDecisionSupport({
  scopeLabel,
  onOpen,
  onOpenRecord,
}: {
  scopeLabel: string;
  onOpen: (view: string) => void;
  onOpenRecord: (view: 'Scenarios' | 'Workforce Plans', id: string) => void;
}) {
  const [data, setData] = useState<DecisionData | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const range = dateRange();
    const query = `from=${range.from}&to=${range.to}`;
    try {
      const [workforce, headcount, joinsExits, insightResponse, scenarios, plans, demands] = await Promise.all([
        apiGet<WorkforceSummary>(`/insights/workforce?${query}`),
        apiGet<DecisionData['headcount']>(`/insights/history/headcount?${query}`),
        apiGet<DecisionData['joinsExits']>(`/insights/history/joins-exits?${query}`),
        apiGet<InsightResponse>('/insights/explainable'),
        apiGet<Scenario[]>('/scenarios'),
        apiGet<Plan[]>('/workforce-plans'),
        apiGet<RecruitmentDemand[]>('/recruitment/demands'),
      ]);
      setData({ workforce, headcount, joinsExits, insightResponse, scenarios, plans, demands });
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load executive decision support');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openInsights = useMemo(
    () => data?.insightResponse.insights.filter((insight) => insight.status === 'OPEN') ?? [],
    [data],
  );
  const decisionPlans = useMemo(
    () => data?.plans.filter((plan) => plan.status === 'SUBMITTED' || plan.status === 'APPROVED') ?? [],
    [data],
  );
  const openDemands = useMemo(() => data?.demands.filter((demand) => demand.status === 'OPEN') ?? [], [data]);
  const latestHeadcount = data?.headcount.points.at(-1);
  const previousHeadcount = data?.headcount.points.at(-2);
  const joins = data?.joinsExits.points.reduce((total, point) => total + point.joins, 0) ?? 0;
  const exits = data?.joinsExits.points.reduce((total, point) => total + point.exits, 0) ?? 0;
  const approvedLeaveDays = data?.workforce.trends.leave.reduce((total, point) => total + point.approvedDays, 0) ?? 0;
  const demandHeadcount = openDemands.reduce((total, demand) => total + demand.requiredHeadcount, 0);
  const resolvedScope = data?.workforce.scope || scopeLabel;

  if (loading)
    return (
      <section className="role-overview app-panel executive-decision-loading">
        <span className="live-spinner" />
        <b>Loading governed decision support</b>
      </section>
    );
  if (!data)
    return (
      <section className="role-overview app-panel executive-decision-loading">
        <ShieldAlert size={22} />
        <b>{message || 'Executive decision support is unavailable'}</b>
        <button className="button small" onClick={() => void load()}>
          Retry
        </button>
      </section>
    );

  return (
    <div className="role-overview executive-decision-support">
      <section className="role-overview-hero app-panel">
        <div>
          <p className="panel-kicker">Executive decision support</p>
          <h2>What is happening, and what decision may be needed?</h2>
          <p>
            Follow persisted workforce evidence through governed scenarios, plans, and HR-controlled recruitment demand.
          </p>
          <div className="executive-scope-context" aria-label={`Viewing ${resolvedScope}`}>
            <span>
              <small>Authorized scope</small>
              <b>{resolvedScope === 'Whole organization' ? 'Entire organization' : resolvedScope}</b>
            </span>
            <button aria-label="Refresh executive decision support" onClick={() => void load()}>
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
      </section>

      {message && <div className="connected-notice">{message}</div>}
      <section className="executive-decision-metrics" aria-label="Current decision-support status">
        <article className="app-panel">
          <Users size={18} />
          <small>Current headcount</small>
          <b>{data.workforce.metrics.active}</b>
          <em>Active or on leave · {data.workforce.metrics.headcount} employee records</em>
        </article>
        <article className="app-panel">
          <ShieldAlert size={18} />
          <small>Open insights</small>
          <b>{openInsights.length}</b>
          <em>Explainable conditions</em>
        </article>
        <article className="app-panel">
          <GitBranch size={18} />
          <small>Recent scenarios</small>
          <b>{data.scenarios.length}</b>
          <em>Persisted versions</em>
        </article>
        <article className="app-panel">
          <ClipboardCheck size={18} />
          <small>Decision plans</small>
          <b>{decisionPlans.length}</b>
          <em>Submitted or approved</em>
        </article>
        <article className="app-panel">
          <BriefcaseBusiness size={18} />
          <small>Open demand</small>
          <b>{demandHeadcount}</b>
          <em>{openDemands.length} linked records</em>
        </article>
      </section>

      <section className="executive-decision-grid">
        <article className="app-panel executive-trend-card">
          <header>
            <div>
              <p className="panel-kicker">Workforce Intelligence</p>
              <h3>Current workforce trends</h3>
            </div>
            <TrendingUp size={20} />
          </header>
          <dl>
            <div>
              <dt>Latest headcount</dt>
              <dd>
                {latestHeadcount?.headcount ?? data.workforce.metrics.active}
                <small>
                  {previousHeadcount
                    ? `${(latestHeadcount?.headcount ?? 0) - previousHeadcount.headcount >= 0 ? '+' : ''}${(latestHeadcount?.headcount ?? 0) - previousHeadcount.headcount} since prior recorded point`
                    : 'Current recorded point'}
                </small>
              </dd>
            </div>
            <div>
              <dt>Joins / exits</dt>
              <dd>
                {joins} / {exits}
                <small>
                  {data.workforce.range.from} to {data.workforce.range.to}
                </small>
              </dd>
            </div>
            <div>
              <dt>Attendance</dt>
              <dd>
                {data.workforce.metrics.attendanceRecordsInRange}
                <small>Recorded entries in range</small>
              </dd>
            </div>
            <div>
              <dt>Approved leave</dt>
              <dd>
                {approvedLeaveDays}
                <small>Days starting in range</small>
              </dd>
            </div>
          </dl>
          {!data.headcount.range.complete && (
            <p className="decision-data-note">
              History is complete from {data.headcount.range.coverageFrom ?? 'the first recorded fact'}; earlier data
              was not invented.
            </p>
          )}
          <button onClick={() => onOpen('Workforce')}>
            Open Workforce Intelligence <ArrowRight size={15} />
          </button>
        </article>

        <article className="app-panel executive-insight-card">
          <header>
            <div>
              <p className="panel-kicker">Explainable Insights</p>
              <h3>Open evidence-backed conditions</h3>
            </div>
            <span>{openInsights.length}</span>
          </header>
          <div>
            {openInsights.slice(0, 4).map((insight) => {
              const relatedScenarios = data.scenarios.filter((scenario) =>
                scenario.result.relatedHiringGap?.relatedInsightIds?.includes(insight.id),
              );
              return (
                <article key={insight.id}>
                  <header>
                    <b>{insightLabels[insight.type] ?? insight.type.replaceAll('_', ' ')}</b>
                    <strong>
                      {formatStatus(insight.severity)} · {formatStatus(insight.status)}
                    </strong>
                  </header>
                  <p>{insight.explanation}</p>
                  <small>Evidence rule: {insight.evidence.rule}</small>
                  <small>
                    Evidence:{' '}
                    {Object.entries(insight.evidence.metrics)
                      .slice(0, 4)
                      .map(([label, value]) => `${label.replaceAll(/([A-Z])/g, ' $1').toLowerCase()}: ${String(value)}`)
                      .join(' · ') || 'No numeric evidence recorded'}
                  </small>
                  <small>
                    Observed {insight.evidence.window.from} to {insight.evidence.window.to} · detected{' '}
                    {new Date(insight.detectedAt).toLocaleString()}
                  </small>
                  {relatedScenarios[0] ? (
                    <button onClick={() => onOpenRecord('Scenarios', relatedScenarios[0]!.id)}>
                      Open related scenario: {relatedScenarios[0]!.name} <ArrowRight size={14} />
                    </button>
                  ) : (
                    <button onClick={() => onOpen('Scenarios')}>
                      Open Scenario Planning <ArrowRight size={14} />
                    </button>
                  )}
                </article>
              );
            })}
            {!openInsights.length && (
              <div className="role-overview-empty">
                <CheckCircle2 size={20} />
                <div>
                  <b>No rules currently report an open condition</b>
                  <span>Evidence was evaluated for the authorized scope.</span>
                </div>
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="app-panel executive-decision-chain">
        <header>
          <div>
            <p className="panel-kicker">Governed decision chain</p>
            <h3>Scenario → Workforce Plan → Recruitment Demand</h3>
          </div>
          <span>Human decision required</span>
        </header>
        <div>
          {data.scenarios.slice(0, 5).map((scenario) => {
            const linkedPlan = data.plans.find((plan) => plan.selectedScenarioId === scenario.id);
            const detailedDemand = data.demands.find((demand) => demand.workforcePlanId === linkedPlan?.id);
            const linkedDemand = detailedDemand ?? linkedPlan?.recruitmentDemand ?? null;
            return (
              <article key={scenario.id}>
                <section>
                  <GitBranch size={17} />
                  <div>
                    <small>Scenario · {formatStatus(scenario.status)}</small>
                    <b>
                      {scenario.name} v{scenario.version}
                    </b>
                    <p>
                      {scenario.department?.name ?? 'Entire organization'} · gap{' '}
                      {scenario.result.workforceGap ?? 'not recorded'} · updated{' '}
                      {new Date(scenario.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <button onClick={() => onOpenRecord('Scenarios', scenario.id)}>
                    Review <ArrowRight size={14} />
                  </button>
                </section>
                <ArrowRight className="decision-chain-arrow" size={17} />
                <section className={!linkedPlan ? 'pending' : ''}>
                  <ClipboardCheck size={17} />
                  <div>
                    <small>Workforce Plan{linkedPlan ? ` · ${formatStatus(linkedPlan.status)}` : ''}</small>
                    <b>{linkedPlan?.name ?? 'No linked plan'}</b>
                    <p>
                      {linkedPlan
                        ? `${linkedPlan.department?.name ?? 'Entire organization'} · gap ${linkedPlan.workforceGap} · updated ${new Date(linkedPlan.updatedAt).toLocaleString()}`
                        : 'Create a governed plan when this scenario is ready.'}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      linkedPlan ? onOpenRecord('Workforce Plans', linkedPlan.id) : onOpen('Workforce Plans')
                    }
                  >
                    {linkedPlan ? 'Review' : 'Open plans'} <ArrowRight size={14} />
                  </button>
                </section>
                <ArrowRight className="decision-chain-arrow" size={17} />
                <section className={!linkedDemand ? 'pending' : ''}>
                  <BriefcaseBusiness size={17} />
                  <div>
                    <small>Recruitment Demand{linkedDemand ? ` · ${formatStatus(linkedDemand.status)}` : ''}</small>
                    <b>{linkedDemand ? `${linkedDemand.requiredHeadcount} required` : 'No linked demand'}</b>
                    <p>
                      {linkedDemand
                        ? detailedDemand?.jobOpening
                          ? `Job opening: ${detailedDemand.jobOpening.title} · ${detailedDemand.jobOpening.status.replaceAll('_', ' ').toLowerCase()}`
                          : `HR linked ${new Date(linkedDemand.createdAt).toLocaleString()}`
                        : linkedPlan?.status === 'APPROVED' && linkedPlan.workforceGap > 0
                          ? 'Approved positive gap awaits HR action.'
                          : 'Requires an approved positive workforce gap.'}
                    </p>
                  </div>
                  {linkedDemand && (
                    <button onClick={() => onOpen('Recruitment Demand')}>
                      Open demand <ArrowRight size={14} />
                    </button>
                  )}
                </section>
              </article>
            );
          })}
          {!data.scenarios.length && (
            <div className="role-overview-empty">
              <Activity size={20} />
              <div>
                <b>No persisted scenarios in this scope</b>
                <span>Open Scenario Planning to create a governed option from recorded workforce data.</span>
              </div>
            </div>
          )}
        </div>
        <section className="executive-plan-register">
          <h4>Submitted and approved workforce plans</h4>
          {decisionPlans.slice(0, 5).map((plan) => (
            <button key={plan.id} onClick={() => onOpenRecord('Workforce Plans', plan.id)}>
              <span>
                <ClipboardCheck size={16} />
              </span>
              <div>
                <b>{plan.name}</b>
                <small>
                  {formatStatus(plan.status)} · {plan.department?.name ?? 'Entire organization'} · gap{' '}
                  {plan.workforceGap} · updated {new Date(plan.updatedAt).toLocaleString()}
                </small>
                <small>
                  Related scenario:{' '}
                  {plan.selectedScenario
                    ? `${plan.selectedScenario.name} v${plan.selectedScenario.version}`
                    : 'Direct workforce-history baseline'}{' '}
                  · Recruitment demand:{' '}
                  {plan.recruitmentDemand
                    ? `${plan.recruitmentDemand.status}, ${plan.recruitmentDemand.requiredHeadcount} required`
                    : 'Not linked'}
                </small>
              </div>
              <ArrowRight size={15} />
            </button>
          ))}
          {!decisionPlans.length && <p>No submitted or approved workforce plans are recorded in this scope.</p>}
        </section>
        <footer>
          These records support review and accountable human decisions. CitiSphere does not recommend or execute
          employment actions.
        </footer>
      </section>
    </div>
  );
}
