'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Building2, ClipboardCheck, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { apiGet } from '../../api';
import {
  ActionPanel,
  AppButton,
  ChartContainer,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionHeader,
  StatCard,
  StatusBadge,
} from '../../ui-foundation';
import { formatDateTime, shortDate } from '../shared/format';

type WorkforceSummary = {
  scope: string;
  generatedAt: string;
  methodology: { headcount: string };
  departments: Array<{ id: string | null; name: string; count: number }>;
  teams: Array<{ id: string | null; name: string; departmentId: string | null; count: number }>;
};

type Insight = {
  id: string;
  departmentId: string | null;
  type: string;
  severity: string;
  status: string;
  explanation: string;
  evidence: { rule: string; window: { from: string; to: string } };
};

type WorkforcePlan = {
  id: string;
  name: string;
  status: string;
  workforceGap: number;
  department: { id: string; name: string } | null;
  selectedScenario: { name: string; version: number } | null;
};

type RecruitmentDemand = {
  id: string;
  requiredHeadcount: number;
  status: string;
  department: { id: string; name: string } | null;
  workforcePlan: { name: string; status: string } | null;
  jobOpening: { title: string; status: string } | null;
};

type DepartmentContext = {
  workforce: WorkforceSummary;
  insights: Insight[];
  plans: WorkforcePlan[];
  demands: RecruitmentDemand[];
};

function label(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

export function ExecutiveDepartmentsPage({ onOpen }: { onOpen: (route: string) => void }) {
  const [context, setContext] = useState<DepartmentContext | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [workforce, insightResponse, plans, demands] = await Promise.all([
        apiGet<WorkforceSummary>('/insights/workforce'),
        apiGet<{ insights: Insight[] }>('/insights/explainable'),
        apiGet<WorkforcePlan[]>('/workforce-plans'),
        apiGet<RecruitmentDemand[]>('/recruitment/demands'),
      ]);
      setContext({ workforce, insights: insightResponse.insights, plans, demands });
    } catch (reason) {
      setContext(null);
      setError(reason instanceof Error ? reason.message : 'Unable to load department context');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedDepartment = context?.workforce.departments.find((department) => department.id === selectedId) ?? null;
  const teams = useMemo(
    () => context?.workforce.teams.filter((team) => team.departmentId === selectedId) ?? [],
    [context, selectedId],
  );
  const insights = useMemo(
    () => context?.insights.filter((insight) => insight.departmentId === selectedId) ?? [],
    [context, selectedId],
  );
  const plans = useMemo(
    () => context?.plans.filter((plan) => plan.department?.id === selectedId) ?? [],
    [context, selectedId],
  );
  const demands = useMemo(
    () => context?.demands.filter((demand) => demand.department?.id === selectedId) ?? [],
    [context, selectedId],
  );

  if (loading)
    return (
      <section className="page-surface executive-departments-page">
        <PageHeader
          eyebrow="Scoped organization comparison"
          title="Departments"
          description="Loading real department context inside your assigned executive scope."
        />
        <LoadingState title="Loading departments" description="Combining workforce, insight and planning records." />
      </section>
    );

  if (!context)
    return (
      <section className="page-surface executive-departments-page">
        <PageHeader
          eyebrow="Scoped organization comparison"
          title="Departments"
          description="Compare governed department context without opening HR administration records."
        />
        <ErrorState
          title="Department context could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  const openInsights = context.insights.filter((insight) => insight.status === 'OPEN');
  const activePlans = context.plans.filter((plan) => ['SUBMITTED', 'APPROVED'].includes(plan.status));
  const openDemands = context.demands.filter((demand) => demand.status === 'OPEN');
  const maxHeadcount = Math.max(1, ...context.workforce.departments.map((department) => department.count));

  return (
    <section className="page-surface executive-departments-page">
      <PageHeader
        eyebrow={`Executive department context · ${context.workforce.scope}`}
        title="Departments"
        description="Compare workforce size, explainable conditions and governed planning records inside your authorized scope."
        meta={<>Refreshed {formatDateTime(context.workforce.generatedAt)}</>}
        action={
          <AppButton variant="secondary" onClick={() => void load()}>
            <RefreshCw size={16} /> Refresh
          </AppButton>
        }
      />

      <div className="executive-department-summary">
        <StatCard
          label="Departments in scope"
          value={context.workforce.departments.length}
          note={context.workforce.scope}
          icon={<Building2 size={18} />}
          tone="info"
        />
        <StatCard
          label="Scoped headcount"
          value={context.workforce.departments.reduce((total, department) => total + department.count, 0)}
          note="Current recorded workforce"
          icon={<Users size={18} />}
          tone="success"
        />
        <StatCard
          label="Open insights"
          value={openInsights.length}
          note="Department-specific conditions"
          icon={<ShieldAlert size={18} />}
          tone="warning"
        />
        <StatCard
          label="Decision plans"
          value={activePlans.length}
          note="Submitted or approved"
          icon={<ClipboardCheck size={18} />}
        />
        <StatCard
          label="Open demand"
          value={openDemands.reduce((total, demand) => total + demand.requiredHeadcount, 0)}
          note={`${openDemands.length} linked records`}
          icon={<BriefcaseBusiness size={18} />}
        />
      </div>

      <ChartContainer
        title="Department workforce comparison"
        description="Select a department to review its teams, explainable insights, workforce plans and recruitment demand."
        summary={<span>{context.workforce.methodology.headcount}</span>}
        empty={
          context.workforce.departments.length ? undefined : (
            <EmptyState
              title="No departments in scope"
              description="No department records are visible to this executive assignment."
            />
          )
        }
      >
        <div className="executive-department-list">
          {context.workforce.departments.map((department) => {
            const departmentInsights = context.insights.filter(
              (insight) => insight.departmentId === department.id && insight.status === 'OPEN',
            ).length;
            const departmentPlans = context.plans.filter(
              (plan) => plan.department?.id === department.id && ['SUBMITTED', 'APPROVED'].includes(plan.status),
            ).length;
            const departmentDemand = context.demands
              .filter((demand) => demand.department?.id === department.id && demand.status === 'OPEN')
              .reduce((total, demand) => total + demand.requiredHeadcount, 0);
            return (
              <button key={department.id ?? department.name} type="button" onClick={() => setSelectedId(department.id)}>
                <span>
                  <b>{department.name}</b>
                  <small>
                    {departmentInsights} open insights · {departmentPlans} decision plans · {departmentDemand} open
                    demand
                  </small>
                </span>
                <i aria-hidden="true">
                  <span style={{ width: `${(department.count / maxHeadcount) * 100}%` }} />
                </i>
                <strong>{department.count}</strong>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </ChartContainer>

      <ActionPanel
        icon={<ShieldAlert size={19} />}
        title="Evidence before action"
        description="Department comparisons use current governed records. Historical movement remains available in Workforce, and all employment decisions remain human-controlled."
        action={
          <AppButton variant="ghost" onClick={() => onOpen('Workforce')}>
            Open Workforce <ArrowRight size={15} />
          </AppButton>
        }
      />

      <Drawer
        open={Boolean(selectedDepartment)}
        title={selectedDepartment?.name ?? 'Department'}
        description="Executive context from records inside your assigned scope."
        onClose={() => setSelectedId(null)}
        footer={
          <div className="executive-department-drawer-actions">
            <AppButton variant="secondary" onClick={() => onOpen('Insights')}>
              View Insights
            </AppButton>
            <AppButton onClick={() => onOpen('Workforce Plans')}>Open Plans</AppButton>
          </div>
        }
      >
        {selectedDepartment && (
          <div className="executive-department-detail">
            <div className="executive-department-detail-stats">
              <StatCard label="Headcount" value={selectedDepartment.count} note="Current recorded workforce" />
              <StatCard label="Teams" value={teams.length} note="Teams represented in scope" />
              <StatCard label="Open insights" value={insights.filter((item) => item.status === 'OPEN').length} />
              <StatCard
                label="Required headcount"
                value={demands
                  .filter((demand) => demand.status === 'OPEN')
                  .reduce((total, demand) => total + demand.requiredHeadcount, 0)}
              />
            </div>

            <section>
              <SectionHeader title="Team distribution" description="Current team membership in this department." />
              {teams.length ? (
                <div className="executive-team-list">
                  {teams.map((team) => (
                    <div key={team.id ?? team.name}>
                      <span>{team.name}</span>
                      <strong>{team.count}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No teams recorded"
                  description="No team membership is currently represented."
                />
              )}
            </section>

            <section>
              <SectionHeader title="Relevant insights" description="Explainable rules evaluated for this department." />
              {insights.length ? (
                <div className="executive-context-list">
                  {insights.map((insight) => (
                    <article key={insight.id}>
                      <header>
                        <b>{label(insight.type)}</b>
                        <span className="ui-status-pair">
                          <StatusBadge status={insight.severity} />
                          <StatusBadge status={insight.status} />
                        </span>
                      </header>
                      <p>{insight.explanation}</p>
                      <small>{insight.evidence.rule}</small>
                      <small>
                        Observed {shortDate(insight.evidence.window.from)} to {shortDate(insight.evidence.window.to)}
                      </small>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No department insights"
                  description="No persisted insight is scoped to this department."
                />
              )}
            </section>

            <section>
              <SectionHeader title="Workforce plans" description="Submitted and approved planning context." />
              {plans.length ? (
                <div className="executive-context-list">
                  {plans.map((plan) => (
                    <article key={plan.id}>
                      <header>
                        <b>{plan.name}</b>
                        <StatusBadge status={plan.status} />
                      </header>
                      <p>Signed workforce gap: {plan.workforceGap}</p>
                      <small>
                        Source:{' '}
                        {plan.selectedScenario
                          ? `${plan.selectedScenario.name} v${plan.selectedScenario.version}`
                          : 'Workforce history'}
                      </small>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No department plans"
                  description="No workforce plan is linked to this department."
                />
              )}
            </section>

            <section>
              <SectionHeader title="Recruitment demand" description="Approved plan demand and linked opening status." />
              {demands.length ? (
                <div className="executive-context-list">
                  {demands.map((demand) => (
                    <article key={demand.id}>
                      <header>
                        <b>{demand.requiredHeadcount} required</b>
                        <StatusBadge status={demand.status} />
                      </header>
                      <p>Source plan: {demand.workforcePlan?.name ?? 'Approved workforce plan'}</p>
                      <small>
                        Job opening:{' '}
                        {demand.jobOpening
                          ? `${demand.jobOpening.title} · ${label(demand.jobOpening.status)}`
                          : 'Not linked'}
                      </small>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No recruitment demand"
                  description="No approved demand is linked to this department."
                />
              )}
            </section>
          </div>
        )}
      </Drawer>
    </section>
  );
}
