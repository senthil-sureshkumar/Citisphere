'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Download, ShieldCheck, SlidersHorizontal, Target } from 'lucide-react';
import { apiFileUrl, apiGet } from '../../api';
import { ReportCenter } from './report-center';
import type { RoleName } from '../workspace/workspace-role';
import { WorkflowEmpty as Empty, WorkflowNotice as Notice } from '../shared/workflow-ui';
import {
  AppButton,
  ChartContainer,
  ErrorState,
  FormField,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
  Tabs,
} from '../../ui-foundation';
import type {
  IntelligenceSection,
  InsightsSummary,
  WorkforceHistory,
  ExplainableInsight,
  ExplainableInsights,
} from './model';
import { ActivitySection, HistorySection, TrendsSection } from './sections';
import { evidenceLabel, evidenceSources, workforcePageTitle } from './model';
import { PearlDateInput } from '../shared/pearl-controls';
import { formatDateTime, shortDate } from '../shared/format';

export function WorkforceIntelligencePage({
  view,
  onOpen,
  role,
}: {
  view: string;
  onOpen?: (route: string) => void;
  role?: RoleName;
}) {
  const [data, setData] = useState<InsightsSummary | null>(null);
  const [history, setHistory] = useState<WorkforceHistory | null>(null);
  const [explainable, setExplainable] = useState<ExplainableInsights | null>(null);
  const [message, setMessage] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [draftRange, setDraftRange] = useState(range);
  const [section, setSection] = useState<IntelligenceSection>(view === 'Insights' ? 'insights' : 'overview');
  useEffect(() => setSection(view === 'Insights' ? 'insights' : 'overview'), [view]);
  useEffect(() => {
    let cancelled = false;
    const query = range.from && range.to ? `?from=${range.from}&to=${range.to}` : '';
    setData(null);
    setHistory(null);
    setExplainable(null);
    setMessage('');
    Promise.all([
      apiGet<InsightsSummary>(`/insights/workforce${query}`),
      apiGet<WorkforceHistory['headcount']>(`/insights/history/headcount${query}`),
      apiGet<WorkforceHistory['joinsExits']>(`/insights/history/joins-exits${query}`),
      apiGet<WorkforceHistory['movements']>(`/insights/history/movements${query}`),
      apiGet<ExplainableInsights>('/insights/explainable'),
    ])
      .then(([result, headcount, joinsExits, movements, explainableResult]) => {
        if (cancelled) return;
        setData(result);
        setHistory({ headcount, joinsExits, movements });
        setExplainable(explainableResult);
        if (!range.from || !range.to) setDraftRange({ from: result.range.from, to: result.range.to });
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
      <section className="page-surface connected-page workforce-intelligence-page">
        <PageHeader
          eyebrow="Governed workforce intelligence"
          title={workforcePageTitle(view)}
          description="Loading live organization metrics within your assigned access scope."
        />
        <Notice text={message} />
        {message ? (
          <ErrorState
            title="Workforce data could not be loaded"
            description="Retry the authorized metrics for the selected date range."
            action={
              <AppButton type="button" variant="secondary" onClick={() => setRange({ ...range })}>
                Try again
              </AppButton>
            }
          />
        ) : (
          <LoadingState
            title="Loading workforce intelligence"
            description="Calculating real metrics inside your authorized scope."
          />
        )}
      </section>
    );
  const common: Array<[string, string | number, string]> = [
    ['Employee records', data.metrics.headcount, 'Includes future starters and leavers'],
    ['Active workforce', data.metrics.active, 'Active or on leave'],
    ['Open roles', data.metrics.openRoles, 'Recruiting'],
    ['Candidates', data.metrics.activeCandidates, 'Distinct active pipeline'],
    ['Pending leave', data.metrics.pendingLeave, 'Requests'],
    [
      'Goal progress',
      `${data.metrics.averageGoalProgress}%`,
      `${data.metrics.goalsAtRisk} at risk · ${data.metrics.goalsCompleted} completed`,
    ],
    ['Reviews due', data.metrics.overdueReviews, 'Open'],
  ];
  const tailored: Record<string, Array<[string, string | number, string]>> = {
    Workload: [
      ['Attendance records', data.metrics.attendanceRecordsInRange, `${data.range.days}-day range`],
      ['Leave requests', data.metrics.leaveRequestsInRange, 'Started in range'],
      [
        'Active goals',
        data.metrics.activeGoals,
        `${data.metrics.goalsNotStarted} not started · ${data.metrics.goalsAtRisk} at risk`,
      ],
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
      ['Candidates', data.metrics.activeCandidates, 'Distinct active pipeline'],
      ['Employee records', data.metrics.headcount, 'Includes future starters and leavers'],
      ['Active workforce', data.metrics.active, 'In role'],
    ],
    Reports:
      role === 'Executive'
        ? [
            ['Employee records', data.metrics.headcount, 'Workforce report'],
            ['Departments', data.departments.length, 'Authorized scope'],
            ['Attendance', data.metrics.attendanceRecordsInRange, `${data.range.days}-day records`],
            ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Performance context'],
          ]
        : [
            ['Employee records', data.metrics.headcount, 'People report'],
            ['Attendance', data.metrics.attendanceRecordsInRange, `${data.range.days}-day records`],
            ['Payroll records', data.metrics.payrollRecords, 'Pay report'],
            ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Performance report'],
          ],
    Team: [
      ['Team members', data.metrics.active, 'Active in permitted scope'],
      ['Pending leave', data.metrics.pendingLeave, 'Awaiting action'],
      ['Active goals', data.metrics.activeGoals, 'In progress'],
      ['Reviews due', data.metrics.overdueReviews, 'Manager action'],
    ],
    'Workforce Planning': [
      ['Current headcount', data.metrics.active, 'Active or on leave'],
      ['Open roles', data.metrics.openRoles, 'Job openings'],
      ['Active workforce', data.metrics.active, 'Available capacity'],
      ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Delivery signal'],
    ],
    'Scenario Planning': [
      ['Current headcount', data.metrics.active, 'Active or on leave'],
      ['Open roles', data.metrics.openRoles, 'Job openings'],
      ['Active workforce', data.metrics.active, 'Available capacity'],
      ['Goal progress', `${data.metrics.averageGoalProgress}%`, 'Delivery signal'],
    ],
    'Risk & Forecasting': [
      ['People in scope', data.metrics.active, 'Active or on leave'],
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
  const metrics = (tailored[view] ?? common).slice(0, 6);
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
    <PageHeader
      eyebrow={`${presentation.eyebrow} · ${data.scope}`}
      title={workforcePageTitle(view)}
      description={`${presentation.copy} ${shortDate(data.range.from)} to ${shortDate(data.range.to)} in ${data.timezone}. ${view === 'Hiring' ? `${data.methodology.recruitment} ` : ''}Refreshed ${formatDateTime(data.generatedAt)}.`}
      action={
        <div className="connected-heading-actions">
          {onOpen && ['Workforce', 'Insights', 'Risk & Forecasting'].includes(view) && (
            <>
              <AppButton onClick={() => onOpen('Scenarios')}>
                <SlidersHorizontal size={16} /> Build scenario
              </AppButton>
              <AppButton variant="secondary" onClick={() => onOpen('Workforce Plans')}>
                <Target size={16} /> Open plans
              </AppButton>
            </>
          )}
          {view !== 'Reports' && (
            <a
              className="ui-button ui-button-secondary"
              href={apiFileUrl(
                `/insights/report.csv?from=${shortDate(data.range.from)}&to=${shortDate(data.range.to)}`,
              )}
            >
              <Download size={16} /> Export CSV
            </a>
          )}
        </div>
      }
    />
  );
  const rangeControls = (
    <form
      className="live-form live-form-grid workforce-range-controls"
      onSubmit={(event) => {
        event.preventDefault();
        setRange(draftRange);
      }}
    >
      <FormField label="Trend from">
        <PearlDateInput
          ariaLabel="Trend from"
          value={draftRange.from}
          max={draftRange.to}
          onValueChange={(value) => setDraftRange((current) => ({ ...current, from: value }))}
        />
      </FormField>
      <FormField label="Trend to">
        <PearlDateInput
          ariaLabel="Trend to"
          value={draftRange.to}
          min={draftRange.from}
          onValueChange={(value) => setDraftRange((current) => ({ ...current, to: value }))}
        />
      </FormField>
      <AppButton type="submit">Apply date range</AppButton>
    </form>
  );
  if (view === 'Reports')
    return (
      <section className="page-surface connected-page">
        {pageHeading}
        {rangeControls}
        <ReportCenter data={data} history={history} audience={role === 'Executive' ? 'EXECUTIVE' : 'HR'} />
      </section>
    );
  return (
    <section className="page-surface connected-page workforce-intelligence-page">
      {pageHeading}
      {rangeControls}
      <div className="live-summary workforce-kpi-grid">
        {metrics.map(([label, value, note]) => (
          <StatCard
            key={String(label)}
            label={String(label)}
            value={value}
            note={note}
            icon={<BarChart3 size={18} />}
            tone="info"
          />
        ))}
      </div>
      {explainable?.insights[0] && section === 'overview' && (
        <section className="workforce-top-condition" aria-label="Top workforce condition">
          <div>
            <small>Top workforce condition</small>
            <b>{insightLabels[explainable.insights[0].type]}</b>
            <p>{explainable.insights[0].explanation}</p>
          </div>
          <span className="ui-status-pair">
            <StatusBadge status={explainable.insights[0].severity} />
            <StatusBadge status={explainable.insights[0].status} />
          </span>
          <AppButton type="button" variant="ghost" onClick={() => setSection('insights')}>
            View evidence
          </AppButton>
        </section>
      )}
      <Tabs
        label="Workforce intelligence sections"
        value={section}
        onChange={setSection}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'workforce', label: 'Workforce' },
          { value: 'time', label: 'Attendance & Leave' },
          { value: 'performance', label: 'Performance & Engagement' },
          { value: 'insights', label: 'Insights', count: explainable?.insights.length ?? 0 },
          { value: 'history', label: 'History & Methodology' },
        ]}
      />
      {history && section === 'history' && <HistorySection history={history} />}
      {explainable && section === 'insights' && (
        <section className={`decision-register explainable-register ${risk ? 'risk-register' : ''}`}>
          <header>
            <div>
              <p className="panel-kicker">Explainable workforce conditions</p>
              <h3>Evidence-backed insights</h3>
              <p>{explainable.methodology}</p>
            </div>
            <span className="explainable-scope">
              <ShieldCheck size={17} />
              {explainable.scope === 'DEPARTMENT' ? 'Department scope' : 'Organization scope'}
            </span>
          </header>
          <div>
            {explainable.insights.map((insight, index) => (
              <article className={`explainable-card is-${insight.status.toLowerCase()}`} key={insight.id}>
                <span className="explainable-index">{String(index + 1).padStart(2, '0')}</span>
                <div className="explainable-card-body">
                  <div className="explainable-card-heading">
                    <b>{insightLabels[insight.type]}</b>
                    <span className="ui-status-pair">
                      <StatusBadge status={insight.severity} />
                      <StatusBadge status={insight.status} />
                    </span>
                  </div>
                  <p>{insight.explanation}</p>
                  <details className="explainable-evidence-disclosure">
                    <summary>Evidence, rule and source</summary>
                    <div className="explainable-card-meta">
                      <small>
                        <b>Scope &amp; period</b>
                        {data.scope} · {shortDate(insight.evidence.window.from)} to{' '}
                        {shortDate(insight.evidence.window.to)}
                      </small>
                      <small>
                        <b>Rule</b>
                        {insight.evidence.rule}
                      </small>
                      <small>
                        <b>Evidence</b>
                        {Object.entries(insight.evidence.metrics)
                          .map(([label, value]) => `${evidenceLabel(label)}: ${String(value)}`)
                          .join(' · ') || 'No numeric evidence recorded'}
                      </small>
                      <small>
                        <b>Sources</b>
                        {evidenceSources(insight.evidence.references) || 'No individual references required'}
                      </small>
                    </div>
                  </details>
                  <small className="explainable-detected">
                    Detected {formatDateTime(insight.detectedAt)}
                    {insight.resolvedAt ? ` · resolved ${formatDateTime(insight.resolvedAt)}` : ''}
                  </small>
                  {onOpen && insight.status === 'OPEN' && (
                    <button className="button ghost small" type="button" onClick={() => onOpen('Scenarios')}>
                      <SlidersHorizontal size={15} /> Model this condition
                    </button>
                  )}
                </div>
              </article>
            ))}
            {!explainable.insights.length && <Empty label="No workforce conditions currently meet a governed rule" />}
          </div>
        </section>
      )}
      {(section === 'overview' || section === 'workforce') && (
        <div className="insights-layout workforce-chart-grid">
          <ChartContainer
            title={presentation.distribution}
            description="Active workforce inside the authorized scope"
            empty={!data.departments.length ? <Empty label="No department records in scope" /> : undefined}
            summary={<span>{data.methodology.headcount}</span>}
          >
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
            </div>
          </ChartContainer>
          <ChartContainer
            title="Workforce by team"
            description="Active workforce grouped by current team"
            empty={!data.teams.length ? <Empty label="No team records in scope" /> : undefined}
          >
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
            </div>
          </ChartContainer>
        </div>
      )}
      {(section === 'time' || section === 'performance') && <TrendsSection data={data} section={section} />}
      {section === 'history' && <ActivitySection data={data} title={presentation.activity} />}
    </section>
  );
}
