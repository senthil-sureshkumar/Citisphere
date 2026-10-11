'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Clock3, Download, ShieldCheck, SlidersHorizontal, Target, TrendingUp, Users } from 'lucide-react';
import { apiFileUrl, apiGet } from './api';
import { ReportCenter } from './report-center';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

type InsightsSummary = {
  generatedAt: string;
  scope: string;
  range: { from: string; to: string; days: number };
  metrics: {
    headcount: number;
    active: number;
    openRoles: number;
    activeCandidates: number;
    pendingLeave: number;
    activeGoals: number;
    averageGoalProgress: number;
    overdueReviews: number;
    completedReviewsInRange: number;
    attendanceRecordsInRange: number;
    leaveRequestsInRange: number;
    engagementResponsesInRange: number;
    payrollNet: number;
    payrollRecords: number;
  };
  departments: Array<{ id: string | null; name: string; count: number }>;
  teams: Array<{ id: string | null; name: string; departmentId: string | null; count: number }>;
  trends: {
    attendance: Array<{ date: string; records: number; completed: number }>;
    leave: Array<{ date: string; requests: number; approvedDays: number; pendingDays: number }>;
    engagement: Array<{
      pulseId: string;
      title: string;
      date: string;
      responseCount: number;
      averageScore: number;
    }>;
    performance: Array<{
      date: string;
      completedReviews: number;
      ratedReviews: number;
      averageRating: number | null;
    }>;
  };
  methodology: Record<'headcount' | 'attendance' | 'leave' | 'engagement' | 'performance', string>;
  audit: Array<{ id: string; action: string; resourceType: string; createdAt: string }>;
};
type WorkforceHistorySeries<T> = {
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  departmentId: string | null;
  range: { requestedFrom: string; from: string; to: string; coverageFrom: string | null; complete: boolean };
  points: T[];
  methodology: string;
};
type WorkforceHistory = {
  headcount: WorkforceHistorySeries<{ date: string; headcount: number; inactive: number }>;
  joinsExits: WorkforceHistorySeries<{ date: string; joins: number; exits: number }>;
  movements: WorkforceHistorySeries<{
    date: string;
    departmentMoves: number;
    teamMoves: number;
    inbound: number;
    outbound: number;
  }>;
};
type ExplainableInsight = {
  id: string;
  organizationId: string;
  departmentId: string | null;
  teamId: string | null;
  type:
    | 'HEADCOUNT_DECLINE'
    | 'INCREASING_EXITS'
    | 'HIGH_LEAVE_ACTIVITY'
    | 'DECLINING_ENGAGEMENT'
    | 'LOW_REVIEW_COMPLETION'
    | 'HIRING_GAP';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'RESOLVED';
  explanation: string;
  evidence: {
    rule: string;
    window: { from: string; to: string };
    metrics: Record<string, number | string | boolean>;
    references: Array<{ type: string; id: string }>;
  };
  detectedAt: string;
  resolvedAt: string | null;
};
type ExplainableInsights = {
  generatedAt: string;
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  methodology: string;
  insights: ExplainableInsight[];
};

function evidenceLabel(value: string) {
  return value
    .replaceAll(/([A-Z])/g, ' $1')
    .replaceAll('_', ' ')
    .trim()
    .toLowerCase();
}

function evidenceSources(references: ExplainableInsight['evidence']['references']) {
  const counts = new Map<string, number>();
  references.forEach((reference) => counts.set(reference.type, (counts.get(reference.type) ?? 0) + 1));
  return Array.from(
    counts,
    ([type, count]) => `${count} ${type.replaceAll(/([A-Z])/g, ' $1').trim()} record${count === 1 ? '' : 's'}`,
  ).join(' · ');
}

function workforcePageTitle(view: string) {
  if (view === 'Workforce') return 'Workforce health';
  if (view === 'Insights') return 'Explainable workforce insights';
  if (view === 'Reports') return 'Scoped workforce reports';
  return view;
}

export function WorkforceIntelligencePage({ view, onOpen }: { view: string; onOpen?: (route: string) => void }) {
  const defaultTo = new Date().toISOString().slice(0, 10);
  const defaultFromDate = new Date(`${defaultTo}T00:00:00.000Z`);
  defaultFromDate.setUTCDate(defaultFromDate.getUTCDate() - 29);
  const defaultFrom = defaultFromDate.toISOString().slice(0, 10);
  const [data, setData] = useState<InsightsSummary | null>(null);
  const [history, setHistory] = useState<WorkforceHistory | null>(null);
  const [explainable, setExplainable] = useState<ExplainableInsights | null>(null);
  const [message, setMessage] = useState('');
  const [range, setRange] = useState({ from: defaultFrom, to: defaultTo });
  const [draftRange, setDraftRange] = useState(range);
  useEffect(() => {
    let cancelled = false;
    const query = `from=${range.from}&to=${range.to}`;
    setData(null);
    setHistory(null);
    setExplainable(null);
    setMessage('');
    Promise.all([
      apiGet<InsightsSummary>(`/insights/workforce?${query}`),
      apiGet<WorkforceHistory['headcount']>(`/insights/history/headcount?${query}`),
      apiGet<WorkforceHistory['joinsExits']>(`/insights/history/joins-exits?${query}`),
      apiGet<WorkforceHistory['movements']>(`/insights/history/movements?${query}`),
      apiGet<ExplainableInsights>('/insights/explainable'),
    ])
      .then(([result, headcount, joinsExits, movements, explainableResult]) => {
        if (cancelled) return;
        setData(result);
        setHistory({ headcount, joinsExits, movements });
        setExplainable(explainableResult);
        setMessage('');
      })
      .catch((error) => {
        if (!cancelled) setMessage(error instanceof Error ? error.message : 'Unable to load workforce insights');
      });
    return () => {
      cancelled = true;
    };
  }, [range]);
  const presentations: Record<
    string,
    {
      eyebrow: string;
      copy: string;
      primary: Array<[string, string | number, string]>;
      distribution: string;
      activity: string;
    }
  > = {
    Workforce: {
      eyebrow: 'Organization health',
      copy: 'Current workforce composition and operating signals within your assigned scope.',
      primary: [],
      distribution: 'Workforce by department',
      activity: 'Recent workforce decisions',
    },
    Workload: {
      eyebrow: 'Capacity and wellbeing',
      copy: 'Attendance, leave pressure and goal load signals for responsible staffing conversations.',
      primary: [],
      distribution: 'Capacity footprint',
      activity: 'Recent workload-related changes',
    },
    'Workforce Planning': {
      eyebrow: 'People planning',
      copy: 'A governed baseline for headcount, hiring demand and capability planning.',
      primary: [],
      distribution: 'Current planning baseline',
      activity: 'Planning inputs and changes',
    },
    Reports: {
      eyebrow: 'Governed reporting',
      copy: 'Exportable workforce measures generated from the same trusted employee records.',
      primary: [],
      distribution: 'Report preview by department',
      activity: 'Latest auditable source changes',
    },
    'Audit Logs': {
      eyebrow: 'Governance ledger',
      copy: 'Traceable, time-stamped activity for decisions made inside your permitted scope.',
      primary: [],
      distribution: 'Records represented by department',
      activity: 'Audit event stream',
    },
    Compensation: {
      eyebrow: 'Reward intelligence',
      copy: 'Payroll coverage and workforce context without exposing private individual pay.',
      primary: [],
      distribution: 'Reward population by department',
      activity: 'Recent governed pay activity',
    },
    Hiring: {
      eyebrow: 'Hiring intelligence',
      copy: 'Open demand and active applicant signals connected to the organization plan.',
      primary: [],
      distribution: 'Hiring context by department',
      activity: 'Recent recruitment activity',
    },
    'Scenario Planning': {
      eyebrow: 'Decision modelling',
      copy: 'Use today’s governed workforce baseline to frame responsible planning scenarios.',
      primary: [],
      distribution: 'Current scenario baseline',
      activity: 'Recent assumptions and changes',
    },
    'Risk & Forecasting': {
      eyebrow: 'Workforce risk',
      copy: 'Review staffing, leave, review and hiring indicators before they become operational gaps.',
      primary: [],
      distribution: 'Exposure by department size',
      activity: 'Latest risk-relevant activity',
    },
    Team: {
      eyebrow: 'Department leadership',
      copy: 'A department-scoped view of people, goals, time and operating activity.',
      primary: [],
      distribution: 'Team footprint',
      activity: 'Recent department activity',
    },
  };
  if (!data)
    return (
      <section className="page-surface connected-page">
        <Heading
          eyebrow="Governed workforce intelligence"
          title={workforcePageTitle(view)}
          copy="Loading live organization metrics within your assigned access scope."
        />
        <Notice text={message} />
        {message ? (
          <div className="connected-empty" role="alert">
            <BarChart3 size={23} />
            <b>Workforce data could not be loaded</b>
            <span>Retry the authorized metrics for the selected date range.</span>
            <button type="button" className="button small" onClick={() => setRange({ ...range })}>
              Try again
            </button>
          </div>
        ) : (
          <Loading />
        )}
      </section>
    );
  const common: Array<[string, string | number, string]> = [
    ['Headcount', data.metrics.headcount, 'People'],
    ['Open roles', data.metrics.openRoles, 'Recruiting'],
    ['Candidates', data.metrics.activeCandidates, 'Active'],
    ['Pending leave', data.metrics.pendingLeave, 'Requests'],
    ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Average'],
    ['Reviews due', data.metrics.overdueReviews, 'Open'],
  ];
  const tailored: Record<string, Array<[string, string | number, string]>> = {
    Workload: [
      ['Attendance records', data.metrics.attendanceRecordsInRange, `${data.range.days}-day range`],
      ['Leave requests', data.metrics.leaveRequestsInRange, 'Started in range'],
      ['Active goals', data.metrics.activeGoals, 'Current recorded goals'],
      ['Reviews completed', data.metrics.completedReviewsInRange, 'Completed in range'],
    ],
    Compensation: [
      ['Payroll records', data.metrics.payrollRecords, 'Current scope'],
      ['Net payroll', data.metrics.payrollNet.toLocaleString(), 'Recorded'],
      ['Active workforce', data.metrics.active, 'Eligible population'],
      ['Reviews due', data.metrics.overdueReviews, 'Reward context'],
    ],
    Hiring: [
      ['Open roles', data.metrics.openRoles, 'Approved demand'],
      ['Candidates', data.metrics.activeCandidates, 'Active pipeline'],
      ['Headcount', data.metrics.headcount, 'Current baseline'],
      ['Active workforce', data.metrics.active, 'In role'],
    ],
    Reports: [
      ['Headcount', data.metrics.headcount, 'People report'],
      ['Attendance', data.metrics.attendanceRecordsInRange, `${data.range.days}-day records`],
      ['Payroll records', data.metrics.payrollRecords, 'Pay report'],
      ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Performance report'],
    ],
    Team: [
      ['Team members', data.metrics.headcount, 'Permitted scope'],
      ['Pending leave', data.metrics.pendingLeave, 'Awaiting action'],
      ['Active goals', data.metrics.activeGoals, 'In progress'],
      ['Reviews due', data.metrics.overdueReviews, 'Manager action'],
    ],
    'Workforce Planning': [
      ['Current headcount', data.metrics.headcount, 'Governed baseline'],
      ['Open demand', data.metrics.openRoles, 'Approved roles'],
      ['Active workforce', data.metrics.active, 'Available capacity'],
      ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Delivery signal'],
    ],
    'Scenario Planning': [
      ['Current headcount', data.metrics.headcount, 'Governed baseline'],
      ['Open demand', data.metrics.openRoles, 'Approved roles'],
      ['Active workforce', data.metrics.active, 'Available capacity'],
      ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Delivery signal'],
    ],
    'Risk & Forecasting': [
      ['People in scope', data.metrics.headcount, 'Exposure base'],
      ['Pending leave', data.metrics.pendingLeave, 'Capacity watch'],
      ['Reviews overdue', data.metrics.overdueReviews, 'Talent risk'],
      ['Open roles', data.metrics.openRoles, 'Hiring dependency'],
    ],
  };
  const presentation = presentations[view] ?? {
    eyebrow: 'Governed workforce intelligence',
    copy: 'Live workforce measures within your assigned access scope.',
    primary: [],
    distribution: 'Department distribution',
    activity: 'Recent governed activity',
  };
  const metrics = tailored[view] ?? common;
  const max = Math.max(1, ...data.departments.map((item) => item.count));
  const teamMax = Math.max(1, ...data.teams.map((item) => item.count));
  const risk = view === 'Risk & Forecasting';
  const insightLabels: Record<ExplainableInsight['type'], string> = {
    HEADCOUNT_DECLINE: 'Headcount decline',
    INCREASING_EXITS: 'Increasing exits',
    HIGH_LEAVE_ACTIVITY: 'High leave activity',
    DECLINING_ENGAGEMENT: 'Declining engagement',
    LOW_REVIEW_COMPLETION: 'Low review completion',
    HIRING_GAP: 'Hiring pipeline gap',
  };
  const pageHeading = (
    <Heading
      eyebrow={`${presentation.eyebrow} · ${data.scope}`}
      title={workforcePageTitle(view)}
      copy={`${presentation.copy} ${data.range.from} to ${data.range.to}. Refreshed ${new Date(data.generatedAt).toLocaleString()}.`}
      action={
        <div className="connected-heading-actions">
          {onOpen && ['Workforce', 'Insights', 'Risk & Forecasting'].includes(view) && (
            <>
              <button className="button small" onClick={() => onOpen('Scenarios')}>
                <SlidersHorizontal size={16} /> Build scenario
              </button>
              <button className="button small" onClick={() => onOpen('Workforce Plans')}>
                <Target size={16} /> Open plans
              </button>
            </>
          )}
          {view !== 'Reports' && (
            <a className="button small" href={apiFileUrl(`/insights/report.csv?from=${range.from}&to=${range.to}`)}>
              <Download size={16} /> Export CSV
            </a>
          )}
        </div>
      }
    />
  );
  const rangeControls = (
    <form
      className="live-form live-form-grid"
      onSubmit={(event) => {
        event.preventDefault();
        setRange(draftRange);
      }}
    >
      <label>
        Trend from
        <input
          type="date"
          value={draftRange.from}
          max={draftRange.to}
          onChange={(event) => setDraftRange((current) => ({ ...current, from: event.target.value }))}
        />
      </label>
      <label>
        Trend to
        <input
          type="date"
          value={draftRange.to}
          min={draftRange.from}
          onChange={(event) => setDraftRange((current) => ({ ...current, to: event.target.value }))}
        />
      </label>
      <button className="button small" type="submit">
        Apply date range
      </button>
    </form>
  );
  if (view === 'Reports')
    return (
      <section className="page-surface connected-page">
        {pageHeading}
        {rangeControls}
        <ReportCenter data={data} history={history} />
      </section>
    );
  return (
    <section className="page-surface connected-page">
      {pageHeading}
      {rangeControls}
      <div className="live-summary">
        {metrics.map(([label, value, note], index) => (
          <article key={String(label)}>
            <span className={['blue', 'green', 'orange'][index % 3]}>
              <BarChart3 size={18} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      {history && (
        <div className="insights-layout">
          <section className="security-card">
            <header>
              <span>
                <TrendingUp size={20} />
              </span>
              <div>
                <h3>Effective-dated headcount</h3>
                <p>{history.headcount.methodology}</p>
              </div>
            </header>
            {!history.headcount.range.complete && (
              <Notice
                text={`History begins ${history.headcount.range.coverageFrom}; earlier dates were not reconstructed.`}
              />
            )}
            <div className="audit-brief">
              {history.headcount.points.slice(-12).map((item) => (
                <article key={item.date}>
                  <span>{item.date}</span>
                  <small>
                    {item.headcount} active · {item.inactive} inactive
                  </small>
                </article>
              ))}
              {!history.headcount.points.length && <Empty label="No workforce history in this range" />}
            </div>
          </section>
          <section className="security-card">
            <header>
              <span>
                <Users size={20} />
              </span>
              <div>
                <h3>Joins, exits and movement</h3>
                <p>Only recorded effective-dated workforce events are counted.</p>
              </div>
            </header>
            <div className="audit-brief">
              {history.joinsExits.points.map((item) => (
                <article key={`join-exit-${item.date}`}>
                  <span>{item.date}</span>
                  <small>
                    {item.joins} joins · {item.exits} exits
                  </small>
                </article>
              ))}
              {history.movements.points.map((item) => (
                <article key={`movement-${item.date}`}>
                  <span>{item.date} movement</span>
                  <small>
                    {item.departmentMoves} department · {item.teamMoves} team
                    {history.movements.scope === 'DEPARTMENT' ? ` · ${item.inbound} in · ${item.outbound} out` : ''}
                  </small>
                </article>
              ))}
              {!history.joinsExits.points.length && !history.movements.points.length && (
                <Empty label="No recorded joins, exits or movements in range" />
              )}
            </div>
          </section>
        </div>
      )}
      {explainable && (
        <section className={`decision-register explainable-register ${risk ? 'risk-register' : ''}`}>
          <header>
            <div>
              <p className="panel-kicker">Explainable workforce conditions</p>
              <h3>Evidence-backed insights</h3>
              <p>{explainable.methodology}</p>
            </div>
            <span>
              <ShieldCheck size={17} />
              {explainable.scope === 'DEPARTMENT' ? 'Department scope' : 'Organization scope'}
            </span>
          </header>
          <div>
            {explainable.insights.map((insight, index) => (
              <article key={insight.id}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <b>{insightLabels[insight.type]}</b>
                  <p>{insight.explanation}</p>
                  <small>
                    Scope: {data.scope} · Observed {insight.evidence.window.from} to {insight.evidence.window.to}
                  </small>
                  <small>Rule: {insight.evidence.rule}</small>
                  <small>
                    Evidence:{' '}
                    {Object.entries(insight.evidence.metrics)
                      .map(([label, value]) => `${evidenceLabel(label)}: ${String(value)}`)
                      .join(' · ') || 'No numeric evidence recorded'}
                  </small>
                  <small>
                    Source records:{' '}
                    {evidenceSources(insight.evidence.references) || 'No individual references required'}
                  </small>
                  <small>
                    Detected {new Date(insight.detectedAt).toLocaleString()}
                    {insight.resolvedAt ? ` · resolved ${new Date(insight.resolvedAt).toLocaleString()}` : ''}
                  </small>
                  {onOpen && insight.status === 'OPEN' && (
                    <button className="button ghost small" type="button" onClick={() => onOpen('Scenarios')}>
                      <SlidersHorizontal size={15} /> Model this condition
                    </button>
                  )}
                </div>
                <strong className={insight.severity === 'HIGH' ? 'attention' : ''}>
                  {insight.severity} · {insight.status}
                </strong>
              </article>
            ))}
            {!explainable.insights.length && <Empty label="No workforce conditions currently meet a governed rule" />}
          </div>
        </section>
      )}
      <div className="insights-layout">
        <section className="security-card">
          <header>
            <span>
              <BarChart3 size={20} />
            </span>
            <div>
              <h3>{presentation.distribution}</h3>
              <p>Only records inside the active access scope</p>
            </div>
          </header>
          <div className="department-bars">
            {data.departments.map((item) => (
              <div key={item.name}>
                <span>{item.name}</span>
                <i>
                  <b style={{ width: `${(item.count / max) * 100}%` }} />
                </i>
                <strong>{item.count}</strong>
              </div>
            ))}
            {!data.departments.length && <Empty label="No department records in scope" />}
          </div>
        </section>
        <section className="security-card">
          <header>
            <span>
              <Users size={20} />
            </span>
            <div>
              <h3>Workforce by team</h3>
              <p>{data.methodology.headcount}</p>
            </div>
          </header>
          <div className="department-bars">
            {data.teams.map((item) => (
              <div key={item.id ?? item.name}>
                <span>{item.name}</span>
                <i>
                  <b style={{ width: `${(item.count / teamMax) * 100}%` }} />
                </i>
                <strong>{item.count}</strong>
              </div>
            ))}
            {!data.teams.length && <Empty label="No team records in scope" />}
          </div>
        </section>
      </div>
      <div className="insights-layout">
        <section className="security-card">
          <header>
            <span>
              <Clock3 size={20} />
            </span>
            <div>
              <h3>Attendance and leave trend</h3>
              <p>{data.methodology.attendance}</p>
            </div>
          </header>
          <div className="audit-brief">
            {data.trends.attendance.map((item) => (
              <article key={`attendance-${item.date}`}>
                <span>{item.date}</span>
                <small>
                  {item.records} records · {item.completed} completed
                </small>
              </article>
            ))}
            {data.trends.leave.map((item) => (
              <article key={`leave-${item.date}`}>
                <span>{item.date} leave</span>
                <small>
                  {item.requests} requests · {item.approvedDays} approved days · {item.pendingDays} pending days
                </small>
              </article>
            ))}
            {!data.trends.attendance.length && !data.trends.leave.length && <Empty label="No time records in range" />}
          </div>
        </section>
        <section className="security-card">
          <header>
            <span>
              <TrendingUp size={20} />
            </span>
            <div>
              <h3>Engagement and performance trend</h3>
              <p>{data.methodology.engagement}</p>
            </div>
          </header>
          <div className="audit-brief">
            {data.trends.engagement.map((item) => (
              <article key={item.pulseId}>
                <span>{item.title}</span>
                <small>
                  {item.date} · {item.averageScore}/5 · {item.responseCount} protected responses
                </small>
              </article>
            ))}
            {data.trends.performance.map((item) => (
              <article key={`performance-${item.date}`}>
                <span>{item.date} reviews</span>
                <small>
                  {item.completedReviews} completed · {item.ratedReviews} rated · average {item.averageRating ?? '—'}
                </small>
              </article>
            ))}
            {!data.trends.engagement.length && !data.trends.performance.length && (
              <Empty label="No protected engagement or completed review trend in range" />
            )}
          </div>
        </section>
      </div>
      <div className="insights-layout">
        <section className="security-card">
          <header>
            <span>
              <ShieldCheck size={20} />
            </span>
            <div>
              <h3>{presentation.activity}</h3>
              <p>Traceable changes from the audit ledger</p>
            </div>
          </header>
          <div className="audit-brief">
            {data.audit.map((item) => (
              <article key={item.id}>
                <span>{item.action.replaceAll('_', ' ')}</span>
                <small>
                  {item.resourceType} · {new Date(item.createdAt).toLocaleString()}
                </small>
              </article>
            ))}
            {!data.audit.length && <Empty label="No governed activity in this scope" />}
          </div>
        </section>
      </div>
    </section>
  );
}
