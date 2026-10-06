'use client';

import {
  Activity,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  FileBarChart,
  Plane,
  ShieldAlert,
  UserPlus,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { ApiDashboard } from './api';
import { ExecutiveDecisionSupport } from './executive-decision-support';

type PrivilegedRole = 'HR' | 'Executive';

function routeForAction(role: PrivilegedRole, action: string) {
  const value = action.toLowerCase();
  if (value.includes('leave')) return role === 'HR' ? 'Attendance & Leave' : 'Workforce';
  if (value.includes('people') || value.includes('employee')) return role === 'HR' ? 'People' : 'Workforce';
  if (value.includes('lifecycle') || value.includes('onboard')) return role === 'HR' ? 'Onboarding' : 'Workforce';
  if (value.includes('recruit') || value.includes('role') || value.includes('hiring'))
    return role === 'HR' ? 'Recruitment' : 'Workforce';
  return role === 'HR' ? 'Overview' : 'Insights';
}

function EmptyAttention({ role }: { role: PrivilegedRole }) {
  return (
    <div className="role-overview-empty">
      <CheckCircle2 size={20} />
      <div>
        <b>No priority actions are currently reported</b>
        <span>
          {role === 'HR'
            ? 'Operational queues can still be reviewed from the workspace navigation.'
            : 'Open Workforce or Insights to review the latest governed measures.'}
        </span>
      </div>
    </div>
  );
}

export function RoleOverview({
  role,
  dashboard,
  scopeLabel,
  onOpen,
  onOpenRecord,
}: {
  role: PrivilegedRole;
  dashboard: ApiDashboard;
  scopeLabel: string;
  onOpen: (view: string) => void;
  onOpenRecord?: (view: 'Scenarios' | 'Workforce Plans', id: string) => void;
}) {
  if (role === 'Executive' && onOpenRecord)
    return <ExecutiveDecisionSupport scopeLabel={scopeLabel} onOpen={onOpen} onOpenRecord={onOpenRecord} />;
  const responsibility = dashboard.responsibility;
  const actions = dashboard.actions ?? [];
  const attendanceRate = responsibility?.people
    ? Math.round((responsibility.attendanceRecordedToday / responsibility.people) * 100)
    : 0;
  const noAttendanceRecord = responsibility
    ? Math.max(0, responsibility.people - responsibility.attendanceRecordedToday - responsibility.onLeaveToday)
    : 0;

  const metrics: Array<{ label: string; value: string | number; note: string; icon: LucideIcon }> =
    role === 'HR'
      ? [
          { label: 'Active employees', value: responsibility?.people ?? 0, note: 'Current workforce', icon: Users },
          {
            label: 'Pending leave',
            value: responsibility?.pendingApprovals ?? 0,
            note: 'Awaiting review',
            icon: Plane,
          },
          { label: 'Lifecycle tasks', value: responsibility?.lifecycleTasks ?? 0, note: 'Open work', icon: Workflow },
          {
            label: 'Open roles',
            value: responsibility?.openRoles ?? 0,
            note: 'Recruitment demand',
            icon: BriefcaseBusiness,
          },
        ]
      : [
          { label: 'Active employees', value: responsibility?.people ?? 0, note: 'Current workforce', icon: Users },
          {
            label: 'Departments',
            value: responsibility?.departments ?? 0,
            note: 'Visible in scope',
            icon: BriefcaseBusiness,
          },
          { label: 'Open roles', value: responsibility?.openRoles ?? 0, note: 'Approved demand', icon: UserPlus },
          {
            label: 'Open reviews',
            value: responsibility?.openReviews ?? 0,
            note: 'Current review cycle',
            icon: CalendarCheck2,
          },
        ];

  return (
    <div className="role-overview">
      <section className="role-overview-hero app-panel">
        <div>
          <p className="panel-kicker">{role === 'HR' ? 'Operational control center' : 'Executive workforce view'}</p>
          <h2>
            {role === 'HR' ? 'What needs operational attention?' : 'What is happening, and what may need a decision?'}
          </h2>
          <p>
            {role === 'HR'
              ? 'Move from current workforce activity into the queues and workflows that require HR action.'
              : 'Start with governed workforce facts, then open the supporting trends before making a decision.'}
          </p>
        </div>
        <div className="role-overview-scope" aria-label={`Viewing ${scopeLabel}`}>
          <small>Viewing</small>
          <b>{scopeLabel}</b>
        </div>
      </section>

      <section className="role-overview-metrics" aria-label="Current workforce measures">
        {metrics.map(({ label, value, note, icon: Icon }) => {
          return (
            <article className="app-panel" key={label}>
              <span>
                <Icon size={19} />
              </span>
              <small>{label}</small>
              <strong>{value}</strong>
              <em>{note}</em>
            </article>
          );
        })}
      </section>

      <section className="role-overview-grid">
        <article className="app-panel role-attention-card">
          <header>
            <div>
              <p className="panel-kicker">Needs attention</p>
              <h3>{role === 'HR' ? 'Operational priorities' : 'Current review queue'}</h3>
            </div>
            <span>{actions.length}</span>
          </header>
          {actions.length ? (
            <div>
              {actions.slice(0, 4).map((action) => (
                <button key={action} onClick={() => onOpen(routeForAction(role, action))}>
                  <span>
                    <Clock3 size={17} />
                  </span>
                  <b>{action}</b>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          ) : (
            <EmptyAttention role={role} />
          )}
        </article>

        {role === 'HR' ? (
          <article className="app-panel role-attendance-card">
            <header>
              <div>
                <p className="panel-kicker">Today</p>
                <h3>Attendance and availability</h3>
              </div>
              <button onClick={() => onOpen('Attendance & Leave')}>Open</button>
            </header>
            <strong>{attendanceRate}%</strong>
            <p>of the current scoped workforce has an attendance record today.</p>
            <dl>
              <div>
                <dt>Recorded</dt>
                <dd>{responsibility?.attendanceRecordedToday ?? 0}</dd>
              </div>
              <div>
                <dt>On leave</dt>
                <dd>{responsibility?.onLeaveToday ?? 0}</dd>
              </div>
              <div>
                <dt>No record</dt>
                <dd>{noAttendanceRecord}</dd>
              </div>
            </dl>
          </article>
        ) : (
          <article className="app-panel executive-evidence-card">
            <header>
              <div>
                <p className="panel-kicker">Decision support</p>
                <h3>Review evidence before action</h3>
              </div>
              <Activity size={20} />
            </header>
            <p>
              Workforce Intelligence contains the real headcount, distribution, attendance, leave, engagement,
              performance, joins, exits and movement measures available for this scope.
            </p>
            <div>
              <button onClick={() => onOpen('Workforce')}>
                Open workforce <ArrowUpRight size={15} />
              </button>
              <button onClick={() => onOpen('Insights')}>
                Review insights <ArrowUpRight size={15} />
              </button>
              <button onClick={() => onOpen('Departments')}>
                View departments <ArrowUpRight size={15} />
              </button>
            </div>
          </article>
        )}
      </section>

      {role === 'HR' ? (
        <section className="role-work-queues" aria-label="HR work areas">
          {(
            [
              {
                label: 'Recruitment',
                detail: `${responsibility?.openRoles ?? 0} open roles`,
                route: 'Recruitment',
                icon: UserPlus,
              },
              {
                label: 'Lifecycle',
                detail: `${responsibility?.lifecycleTasks ?? 0} open tasks`,
                route: 'Onboarding',
                icon: Workflow,
              },
              {
                label: 'Performance',
                detail: `${responsibility?.openReviews ?? 0} open reviews`,
                route: 'Performance',
                icon: CalendarCheck2,
              },
              {
                label: 'Payroll',
                detail: 'Open payroll operations',
                route: 'Payroll & Compensation',
                icon: FileBarChart,
              },
            ] as Array<{ label: string; detail: string; route: string; icon: LucideIcon }>
          ).map(({ label, detail, route, icon: Icon }) => {
            return (
              <button className="app-panel" key={label} onClick={() => onOpen(route)}>
                <span>
                  <Icon size={19} />
                </span>
                <div>
                  <b>{label}</b>
                  <small>{detail}</small>
                </div>
                <ArrowUpRight size={15} />
              </button>
            );
          })}
        </section>
      ) : (
        <section className="strategic-preview app-panel">
          <header>
            <div>
              <p className="panel-kicker">Product roadmap</p>
              <h3>Move from observed conditions to explicit workforce options</h3>
            </div>
            <span>Planning workflows live</span>
          </header>
          <p>
            Scenario modelling and workforce plans now use persisted assumptions, recorded workforce baselines, and
            auditable human approval workflows.
          </p>
          <div>
            <button onClick={() => onOpen('Scenarios')}>
              <ShieldAlert size={17} /> Scenarios <small>Live</small>
            </button>
            <button onClick={() => onOpen('Workforce Plans')}>
              <Workflow size={17} /> Workforce Plans <small>Live</small>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export function StrategicPreviewPage({ feature }: { feature: 'Scenarios' | 'Workforce Plans' }) {
  return (
    <section className="page-surface strategic-preview-page">
      <div className="strategic-preview app-panel">
        <header>
          <div>
            <p className="panel-kicker">Preview</p>
            <h2>{feature}</h2>
          </div>
          <span>Coming soon</span>
        </header>
        <p>
          {feature === 'Scenarios'
            ? 'Scenario modelling is not available until assumptions, persisted versions, calculations and comparison results are implemented.'
            : 'Workforce Plans are not available until planning periods, targets, gaps, approvals and scenario integration are implemented.'}
        </p>
        <div className="strategic-preview-disabled" aria-label={`${feature} unavailable`}>
          <ShieldAlert size={20} />
          <div>
            <b>No simulated or sample results are shown</b>
            <span>Use Workforce and Insights for currently supported, database-backed analysis.</span>
          </div>
        </div>
      </div>
    </section>
  );
}
