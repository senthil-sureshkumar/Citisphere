'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  DataTable,
  Facts,
  humanize,
  money,
  Resource,
  Section,
  shortDate,
  StatusBadge,
  useApi,
  type Column,
} from './data-view';
import type { PlanSummary } from './decision-thread-model';
import type { Insight } from './hr-overview-data';
import { classicViewHref } from './nav';
import { MetricTiles } from './overview-hero';
import { PayrollRunForm } from './payroll-run-form';
import { PayrollStep } from './payroll-step';
import { primaryRole, useRestoredSession, type WorkspaceRole } from './session';
import { EmptyPanel } from './states';
import { Button } from './ui';
import { WorkforceSignal } from './workforce-signal';

/**
 * Organisation-level pages for HR and Executives. The Executive pages show aggregates only: counts and totals the
 * API computes for the organisation or department, never a named person's record.
 */
const classicLink = (role: WorkspaceRole, view: string, label: string) => (
  <a className="cl-button is-secondary" href={classicViewHref(role, view)}>
    {label}
  </a>
);

/* ---- Workforce (Executive) ---------------------------------------------------------------------------------- */

type WorkforceInsights = {
  scope: string;
  range: { from: string; to: string; days: number };
  metrics: Record<string, number>;
  departments: Array<{ id: string; name: string; count: number }>;
  teams: Array<{ id: string; name: string; count: number }>;
  methodology: Record<string, string>;
};

const countColumns = (first: string): Column<{ id: string; name: string; count: number }>[] => [
  { header: first, rowHeader: true, cell: (row) => row.name },
  { header: 'People', cell: (row) => row.count },
];

export function WorkforceView() {
  const insights = useApi<WorkforceInsights>('/insights/workforce');
  return (
    <Resource state={insights} name="Workforce figures">
      {(data) => (
        <>
          <p className="cl-metric-note">
            {data.scope} · {shortDate(data.range.from)} to {shortDate(data.range.to)} ({data.range.days} days)
          </p>
          <MetricTiles
            label="Workforce figures"
            tiles={[
              {
                key: 'headcount',
                label: 'Headcount',
                note: 'Active people',
                accent: 'peach',
                value: data.metrics.headcount,
              },
              {
                key: 'openRoles',
                label: 'Open roles',
                note: 'Approved demand',
                accent: 'rose',
                value: data.metrics.openRoles,
              },
              {
                key: 'goals',
                label: 'Goal progress',
                note: 'Average across active goals',
                accent: 'butter',
                value:
                  typeof data.metrics.averageGoalProgress === 'number' ? `${data.metrics.averageGoalProgress}%` : null,
              },
              {
                key: 'reviews',
                label: 'Overdue reviews',
                note: 'Past their due date',
                accent: 'mauve',
                value: data.metrics.overdueReviews,
              },
            ]}
          />
          <Section id="by-department-title" title="By department">
            <DataTable
              caption="Headcount by department"
              rows={data.departments}
              columns={countColumns('Department')}
              rowKey={(row) => row.id}
              emptyTitle="No departments"
              emptyText="Departments in your scope appear here."
            />
          </Section>
          <Section id="by-team-title" title="By team">
            <DataTable
              caption="Headcount by team"
              rows={data.teams}
              columns={countColumns('Team')}
              rowKey={(row) => row.id}
              emptyTitle="No teams"
              emptyText="Teams in your scope appear here."
            />
          </Section>
          <Section id="method-title" title="How these figures are measured">
            <Facts items={Object.entries(data.methodology).map(([key, text]) => [humanize(key.toUpperCase()), text])} />
          </Section>
        </>
      )}
    </Resource>
  );
}

/* ---- Departments -------------------------------------------------------------------------------------------- */

type Department = {
  id: string;
  code: string;
  name: string;
  _count: { employees: number; teams: number; jobOpenings: number };
};

const departmentColumns: Column<Department>[] = [
  {
    header: 'Department',
    rowHeader: true,
    cell: (row) => (
      <>
        <strong>{row.name}</strong>
        <small>{row.code}</small>
      </>
    ),
  },
  { header: 'People', cell: (row) => row._count.employees },
  { header: 'Teams', cell: (row) => row._count.teams },
  { header: 'Job openings', cell: (row) => row._count.jobOpenings },
];

export function DepartmentsView() {
  const departments = useApi<Department[]>('/organization/departments');
  return (
    <Section first id="departments-title" title="Departments">
      <Resource state={departments} name="Departments">
        {(rows) => (
          <DataTable
            caption="Departments and their size"
            rows={rows}
            columns={departmentColumns}
            rowKey={(row) => row.id}
            emptyTitle="No departments"
            emptyText="Departments in your scope appear here."
          />
        )}
      </Resource>
    </Section>
  );
}

/* ---- Insights ----------------------------------------------------------------------------------------------- */

export function InsightsView() {
  const insights = useApi<{ methodology: string; insights: Insight[] }>('/insights/explainable');
  return (
    <Resource state={insights} name="Insights">
      {(data) => {
        const open = data.insights.filter((insight) => insight.status === 'OPEN');
        const resolved = data.insights.length - open.length;
        return (
          <>
            <p className="cl-metric-note">{data.methodology}</p>
            <section className="cl-intelligence-panel cl-section" aria-labelledby="open-signals-title">
              <header>
                <h2 id="open-signals-title">Open signals</h2>
                <p>
                  {open.length} open · {resolved} resolved
                </p>
              </header>
              <div>
                {open.length === 0 ? (
                  <EmptyPanel title="No open signals">Nothing the system tracks needs attention right now.</EmptyPanel>
                ) : (
                  open.map((insight) => <WorkforceSignal key={insight.id} insight={insight} />)
                )}
              </div>
            </section>
          </>
        );
      }}
    </Resource>
  );
}

/* ---- Scenarios ---------------------------------------------------------------------------------------------- */

type Scenario = {
  id: string;
  name: string;
  status: string;
  version: number;
  department: { name: string } | null;
  result: { baselineHeadcount?: number; scenarioHeadcount?: number; headcountChange?: number } | null;
};

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
const scenarioColumns: Column<Scenario>[] = [
  {
    header: 'Scenario',
    rowHeader: true,
    cell: (row) => (
      <>
        <strong>{row.name}</strong>
        <small>Version {row.version}</small>
      </>
    ),
  },
  { header: 'Department', cell: (row) => row.department?.name ?? 'Organization' },
  { header: 'Baseline', cell: (row) => row.result?.baselineHeadcount ?? 'Not available' },
  { header: 'Scenario', cell: (row) => row.result?.scenarioHeadcount ?? 'Not available' },
  {
    header: 'Change',
    cell: (row) =>
      typeof row.result?.headcountChange === 'number' ? signed(row.result.headcountChange) : 'Not available',
  },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
];

/** The signed-in role, for links into the matching classic workspace. Until the session is restored, HR is assumed. */
function useRole(): WorkspaceRole {
  const session = useRestoredSession();
  return session ? primaryRole(session) : 'HR';
}

export function ScenariosView() {
  const role = useRole();
  const scenarios = useApi<Scenario[]>('/scenarios');
  return (
    <Section
      first
      id="scenarios-title"
      title="Scenarios"
      action={classicLink(role, 'Scenarios', 'Model in classic Scenarios')}
    >
      <Resource state={scenarios} name="Scenarios">
        {(rows) => (
          <DataTable
            caption="Workforce scenarios, in headcount"
            rows={rows}
            columns={scenarioColumns}
            rowKey={(row) => row.id}
            emptyTitle="No scenarios yet"
            emptyText="Scenarios modelled from workforce evidence appear here."
          />
        )}
      </Resource>
    </Section>
  );
}

/* ---- Hiring demand ------------------------------------------------------------------------------------------ */

type Demand = {
  id: string;
  requiredHeadcount: number;
  status: string;
  department: { name: string } | null;
  workforcePlan: { id?: string; name: string } | null;
  workforcePlanId: string;
  jobOpening: { title: string; status: string } | null;
  capacity: { approved: number; reservedByOffers: number; filled: number; available: number };
};

const demandColumns: Column<Demand>[] = [
  { header: 'Department', rowHeader: true, cell: (row) => row.department?.name ?? 'Organization' },
  {
    header: 'Workforce plan',
    cell: (row) => (
      <Link href={`/app/decisions/plans/${row.workforcePlanId}`}>{row.workforcePlan?.name ?? 'Open plan'}</Link>
    ),
  },
  { header: 'Required', cell: (row) => row.requiredHeadcount },
  { header: 'Filled', cell: (row) => row.capacity.filled },
  { header: 'Offers out', cell: (row) => row.capacity.reservedByOffers },
  { header: 'Available', cell: (row) => <strong>{row.capacity.available}</strong> },
  {
    header: 'Job opening',
    cell: (row) => (row.jobOpening ? `${row.jobOpening.title} (${humanize(row.jobOpening.status)})` : 'Not opened yet'),
  },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
];

export function HiringDemandView() {
  const demands = useApi<Demand[]>('/recruitment/demands');
  return (
    <Section first id="demand-title" title="Recruitment demand">
      <p className="cl-metric-note">Demand exists only for approved workforce plans with a positive gap.</p>
      <Resource state={demands} name="Recruitment demand">
        {(rows) => (
          <DataTable
            caption="Recruitment demand and seats, in headcount"
            rows={rows}
            columns={demandColumns}
            rowKey={(row) => row.id}
            emptyTitle="No recruitment demand"
            emptyText="Demand appears here once a workforce plan with a gap is approved."
          />
        )}
      </Resource>
    </Section>
  );
}

/* ---- Reports (HR and Executive) ----------------------------------------------------------------------------- */

const planColumns: Column<PlanSummary>[] = [
  { header: 'Plan', rowHeader: true, cell: (row) => <Link href={`/app/decisions/plans/${row.id}`}>{row.name}</Link> },
  { header: 'Department', cell: (row) => row.department?.name ?? 'Organization' },
  { header: 'Period', cell: (row) => `${shortDate(row.planningPeriodStart)} to ${shortDate(row.planningPeriodEnd)}` },
  { header: 'Gap', cell: (row) => signed(row.workforceGap) },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
];

export function ReportsView() {
  const role = useRole();
  const insights = useApi<WorkforceInsights>('/insights/workforce');
  const plans = useApi<PlanSummary[]>('/workforce-plans');
  return (
    <>
      <Section
        first
        id="summary-title"
        title="Workforce summary"
        action={classicLink(role, role === 'HR' ? 'Insights & Reports' : 'Reports', 'Export in classic reports')}
      >
        <Resource state={insights} name="The workforce summary">
          {(data) => (
            <>
              <p className="cl-metric-note">
                {data.scope} · {shortDate(data.range.from)} to {shortDate(data.range.to)}
              </p>
              <Facts
                items={[
                  ['Headcount', data.metrics.headcount],
                  ['Open roles', data.metrics.openRoles],
                  ['Active candidates', data.metrics.activeCandidates],
                  ['Leave requests in range', data.metrics.leaveRequestsInRange],
                  ['Attendance records in range', data.metrics.attendanceRecordsInRange],
                  ['Active goals', data.metrics.activeGoals],
                  ['Average goal progress', `${data.metrics.averageGoalProgress}%`],
                  ['Overdue reviews', data.metrics.overdueReviews],
                ]}
              />
            </>
          )}
        </Resource>
      </Section>
      <Section id="plans-report-title" title="Workforce plans">
        <Resource state={plans} name="Workforce plans">
          {(rows) => (
            <DataTable
              caption="Workforce plans and their status"
              rows={rows}
              columns={planColumns}
              rowKey={(row) => row.id}
              emptyTitle="No workforce plans"
              emptyText="Plans appear here once they are created."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

/* ---- Performance (HR) --------------------------------------------------------------------------------------- */

type Person = { firstName: string; lastName: string; jobTitle: string };
type OrgReview = {
  id: string;
  cycleName: string;
  status: string;
  rating: number | null;
  dueDate: string | null;
  employee: Person;
};
type OrgGoal = {
  id: string;
  title: string;
  status: string;
  progress: number;
  targetDate: string | null;
  employee: Person;
};

const personCell = (person: Person) => (
  <>
    <strong>
      {person.firstName} {person.lastName}
    </strong>
    <small>{person.jobTitle}</small>
  </>
);
const orgReviewColumns: Column<OrgReview>[] = [
  { header: 'Person', rowHeader: true, cell: (row) => personCell(row.employee) },
  { header: 'Review cycle', cell: (row) => row.cycleName },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  { header: 'Due', cell: (row) => shortDate(row.dueDate) },
  { header: 'Rating', cell: (row) => (row.rating === null ? 'Not rated yet' : `${row.rating} of 5`) },
];
const orgGoalColumns: Column<OrgGoal>[] = [
  { header: 'Person', rowHeader: true, cell: (row) => personCell(row.employee) },
  { header: 'Goal', cell: (row) => row.title },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  { header: 'Progress', cell: (row) => `${row.progress}%` },
  { header: 'Target date', cell: (row) => shortDate(row.targetDate) },
];

export function PerformanceView() {
  const reviews = useApi<OrgReview[]>('/talent/reviews');
  const goals = useApi<OrgGoal[]>('/talent/goals');
  return (
    <>
      <Section
        first
        id="org-reviews-title"
        title="Reviews"
        action={classicLink('HR', 'Talent', 'Manage in classic Talent')}
      >
        <Resource state={reviews} name="Reviews">
          {(rows) => (
            <DataTable
              caption="Performance reviews across the organization"
              rows={rows}
              columns={orgReviewColumns}
              rowKey={(row) => row.id}
              emptyTitle="No reviews"
              emptyText="Reviews appear here once a cycle is started."
            />
          )}
        </Resource>
      </Section>
      <Section id="org-goals-title" title="Goals">
        <Resource state={goals} name="Goals">
          {(rows) => (
            <DataTable
              caption="Goals across the organization"
              rows={rows}
              columns={orgGoalColumns}
              rowKey={(row) => row.id}
              emptyTitle="No goals"
              emptyText="Goals people set appear here."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

/* ---- Pay & benefits (HR) ------------------------------------------------------------------------------------ */

type PayrollRun = {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  currency: string;
  status: string;
  _count: { items: number };
  totals: { gross: number; deductions: number; net: number };
};

const runColumns = (reload: () => void): Column<PayrollRun>[] => [
  {
    header: 'Pay period',
    rowHeader: true,
    cell: (row) => `${shortDate(row.periodStart)} to ${shortDate(row.periodEnd)}`,
  },
  { header: 'Pay date', cell: (row) => shortDate(row.payDate) },
  { header: 'People', cell: (row) => row._count.items },
  { header: 'Gross', cell: (row) => money(row.totals.gross, row.currency) },
  { header: 'Deductions', cell: (row) => money(row.totals.deductions, row.currency) },
  { header: 'Net', cell: (row) => <strong>{money(row.totals.net, row.currency)}</strong> },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  {
    header: 'Next step',
    cell: (row) => (
      <PayrollStep
        id={row.id}
        period={`${shortDate(row.periodStart)} to ${shortDate(row.periodEnd)}`}
        status={row.status}
        onChanged={reload}
      />
    ),
  },
];

export function PayBenefitsView() {
  const runs = useApi<PayrollRun[]>('/payroll/runs');
  const [preparing, setPreparing] = useState(false);
  const benefits = useApi<unknown[]>('/benefits');
  return (
    <>
      <Section
        first
        id="runs-title"
        title="Payroll runs"
        action={
          <Button
            variant={preparing ? 'secondary' : 'primary'}
            aria-expanded={preparing}
            aria-controls="payroll-run-form"
            onClick={() => setPreparing((open) => !open)}
          >
            {preparing ? 'Close form' : 'Prepare a run'}
          </Button>
        }
      >
        {preparing ? (
          <div id="payroll-run-form" className="cl-form-panel">
            <PayrollRunForm
              onCreated={() => {
                setPreparing(false);
                runs.reload();
              }}
            />
          </div>
        ) : null}
        <p className="cl-metric-note">Run totals only. The person who prepares a run cannot approve it.</p>
        <Resource state={runs} name="Payroll runs">
          {(rows) => (
            <DataTable
              caption="Payroll runs and their totals"
              rows={rows}
              columns={runColumns(runs.reload)}
              rowKey={(row) => row.id}
              emptyTitle="No payroll runs"
              emptyText="Runs appear here once payroll is prepared."
            />
          )}
        </Resource>
      </Section>
      <Section id="benefits-title" title="Benefits">
        <Resource state={benefits} name="Benefits">
          {(rows) =>
            rows.length === 0 ? (
              <EmptyPanel title="No benefit plans">Benefit plans set up in classic Payroll appear here.</EmptyPanel>
            ) : (
              <p>
                {rows.length} benefit {rows.length === 1 ? 'plan is' : 'plans are'} set up. Enrolments are managed in
                the classic Payroll view.
              </p>
            )
          }
        </Resource>
      </Section>
    </>
  );
}

/* ---- Settings (HR) ------------------------------------------------------------------------------------------ */

type OrganizationSettings = {
  name: string;
  legalName: string | null;
  timezone: string;
  locale: string;
  currency: string;
  status: string;
};
type Team = {
  id: string;
  name: string;
  active: boolean;
  department: { name: string } | null;
  _count: { employees: number };
};
type Location = {
  id: string;
  name: string;
  city: string;
  country: string;
  active: boolean;
  _count: { employees: number };
};

const teamColumns: Column<Team>[] = [
  { header: 'Team', rowHeader: true, cell: (row) => row.name },
  { header: 'Department', cell: (row) => row.department?.name ?? 'Not assigned' },
  { header: 'People', cell: (row) => row._count.employees },
  { header: 'State', cell: (row) => (row.active ? 'Active' : 'Inactive') },
];
const locationColumns: Column<Location>[] = [
  { header: 'Location', rowHeader: true, cell: (row) => row.name },
  { header: 'City', cell: (row) => `${row.city}, ${row.country}` },
  { header: 'People', cell: (row) => row._count.employees },
  { header: 'State', cell: (row) => (row.active ? 'Active' : 'Inactive') },
];

export function SettingsView() {
  const settings = useApi<OrganizationSettings>('/organization/settings');
  const departments = useApi<Department[]>('/organization/departments');
  const teams = useApi<Team[]>('/organization/teams');
  const locations = useApi<Location[]>('/organization/locations');
  return (
    <>
      <Section
        first
        id="organization-title"
        title="Organization"
        action={classicLink('HR', 'Administration', 'Change in classic Administration')}
      >
        <Resource state={settings} name="Organization settings">
          {(data) => (
            <Facts
              items={[
                ['Name', data.name],
                ['Legal name', data.legalName],
                ['Time zone', data.timezone],
                ['Locale', data.locale],
                ['Currency', data.currency],
                ['Status', <StatusBadge key="status" status={data.status} />],
              ]}
            />
          )}
        </Resource>
      </Section>
      <Section id="settings-departments-title" title="Departments">
        <Resource state={departments} name="Departments">
          {(rows) => (
            <DataTable
              caption="Departments and their size"
              rows={rows}
              columns={departmentColumns}
              rowKey={(row) => row.id}
              emptyTitle="No departments"
              emptyText="Departments appear here once they are created."
            />
          )}
        </Resource>
      </Section>
      <Section id="settings-teams-title" title="Teams">
        <Resource state={teams} name="Teams">
          {(rows) => (
            <DataTable
              caption="Teams"
              rows={rows}
              columns={teamColumns}
              rowKey={(row) => row.id}
              emptyTitle="No teams"
              emptyText="Teams appear here once they are created."
            />
          )}
        </Resource>
      </Section>
      <Section id="settings-locations-title" title="Locations">
        <Resource state={locations} name="Locations">
          {(rows) => (
            <DataTable
              caption="Locations"
              rows={rows}
              columns={locationColumns}
              rowKey={(row) => row.id}
              emptyTitle="No locations"
              emptyText="Locations appear here once they are created."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}
