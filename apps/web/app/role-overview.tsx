'use client';

import { useEffect, useState } from 'react';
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
import { apiGet, type ApiDashboard } from './api';
import { ExecutiveDecisionSupport } from './executive-decision-support';
import { AppButton, EmptyState, ErrorState, LoadingState, SectionHeader, StatusBadge, Timeline } from './ui-foundation';

type PrivilegedRole = 'HR' | 'Executive';

function routeForAction(role: PrivilegedRole, action: string) {
  const value = action.toLowerCase();
  if (value.includes('leave')) return role === 'HR' ? 'Attendance & Leave' : 'Workforce';
  if (value.includes('people') || value.includes('employee')) return role === 'HR' ? 'People' : 'Workforce';
  if (value.includes('lifecycle') || value.includes('onboard')) return role === 'HR' ? 'Onboarding' : 'Workforce';
  if (value.includes('recruit') || value.includes('role') || value.includes('hiring'))
    return role === 'HR' ? 'Recruitment' : 'Workforce';
  return role === 'HR' ? 'HR Overview' : 'Insights';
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
  const responsibility = dashboard.responsibility;
  const actions = dashboard.actions ?? [];
  const [auditEvents, setAuditEvents] = useState<
    Array<{
      id: string;
      action: string;
      resourceType: string;
      createdAt: string;
      actor?: { email: string; employee?: { firstName: string; lastName: string } | null } | null;
    }>
  >([]);
  const [workItems, setWorkItems] = useState<
    Array<{
      id: string;
      title: string;
      detail: string;
      status: string;
      priority: string;
      route: string;
      action: string;
    }>
  >([]);
  const [auditState, setAuditState] = useState<'loading' | 'ready' | 'error'>(role === 'HR' ? 'loading' : 'ready');
  const [setup, setSetup] = useState<{ departments: number; teams: number; people: number; leaders: number } | null>(
    null,
  );
  const [hrContextReload, setHrContextReload] = useState(0);

  useEffect(() => {
    if (role !== 'HR') return;
    let current = true;
    setAuditState('loading');
    void Promise.allSettled([
      apiGet<typeof auditEvents>('/audit'),
      apiGet<{ items: typeof workItems }>('/dashboard/work-items'),
      Promise.all([
        apiGet<Array<{ id: string }>>('/organization/departments'),
        apiGet<Array<{ id: string }>>('/organization/teams'),
        apiGet<Array<{ id: string }>>('/people'),
        apiGet<Array<{ assignments: Array<{ role: string }> }>>('/invitations/users/access'),
      ]),
    ]).then(([events, work, setupData]) => {
      if (!current) return;
      if (events.status === 'fulfilled') {
        setAuditEvents(events.value.slice(0, 5));
        setAuditState('ready');
      } else {
        setAuditEvents([]);
        setAuditState('error');
      }
      setWorkItems(work.status === 'fulfilled' && Array.isArray(work.value.items) ? work.value.items.slice(0, 6) : []);
      if (setupData.status === 'fulfilled') {
        const [departments, teams, people, users] = setupData.value;
        setSetup({
          departments: departments.length,
          teams: teams.length,
          people: people.length,
          leaders: users.filter((user) =>
            user.assignments.some((assignment) => ['HR', 'EXECUTIVE'].includes(assignment.role)),
          ).length,
        });
      }
    });
    return () => {
      current = false;
    };
  }, [hrContextReload, role]);
  if (role === 'Executive' && onOpenRecord)
    return <ExecutiveDecisionSupport scopeLabel={scopeLabel} onOpen={onOpen} onOpenRecord={onOpenRecord} />;
  const attendanceRate = responsibility?.people
    ? Math.round((responsibility.attendanceRecordedToday / responsibility.people) * 100)
    : 0;
  // A rate needs records to measure; with none recorded today the figure is missing, not 0%.
  const attendanceRecorded = (responsibility?.attendanceRecordedToday ?? 0) + (responsibility?.onLeaveToday ?? 0) > 0;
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

      {role === 'HR' && setup && (setup.people <= 1 || setup.teams === 0) && (
        <section className="app-panel role-attention-card" aria-label="Organization setup checklist">
          <header>
            <div>
              <p className="panel-kicker">New workspace setup</p>
              <h3>Build the organization in a clear order</h3>
              <p>Use the existing governed pages; no separate setup wizard or duplicate records are created.</p>
            </div>
          </header>
          <div>
            {[
              ['Organization profile', 'Settings', true],
              ['Departments', 'Organization Structure', setup.departments > 0],
              ['Teams', 'Organization Structure', setup.teams > 0],
              ['Leadership authority', 'Company Access', setup.leaders > 0],
              ['Employees', 'People', setup.people > 1],
              ['Invitations and first login', 'Company Access', setup.people > 1],
            ].map(([label, route, complete]) => (
              <button key={label as string} onClick={() => onOpen(route as string)}>
                <span>{complete ? <CheckCircle2 size={17} /> : <ArrowUpRight size={17} />}</span>
                <span className="role-attention-copy">
                  <b>{label as string}</b>
                  <small>{complete ? 'Ready' : 'Open setup step'}</small>
                </span>
                <StatusBadge status={complete ? 'COMPLETE' : 'PENDING'} />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="role-overview-grid">
        <article className="app-panel role-attention-card">
          <header>
            <div>
              <p className="panel-kicker">Needs attention</p>
              <h3>{role === 'HR' ? 'Operational priorities' : 'Current review queue'}</h3>
            </div>
            <span>{workItems.length || actions.length}</span>
          </header>
          {workItems.length ? (
            <div>
              {workItems.map((item) => (
                <button key={item.id} onClick={() => onOpen(item.route)}>
                  <span>
                    <Clock3 size={17} />
                  </span>
                  <span className="role-attention-copy">
                    <b>{item.title.replace(/\breview\s+review\b/gi, 'review')}</b>
                    <small title={item.detail}>{item.detail}</small>
                  </span>
                  <StatusBadge status={item.status} />
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          ) : actions.length ? (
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
              <AppButton variant="secondary" onClick={() => onOpen('Attendance & Leave')}>
                Review attendance
              </AppButton>
            </header>
            {attendanceRecorded ? (
              <>
                <strong>{attendanceRate}%</strong>
                <p>of the current scoped workforce has an attendance record today.</p>
              </>
            ) : (
              <>
                <strong>No records</strong>
                <p>No attendance has been recorded today, so no rate can be shown.</p>
              </>
            )}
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
        <>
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
          <section className="app-panel hr-recent-activity">
            <SectionHeader
              title="Latest governed HR events"
              description="A safe summary of recent organization activity. Open Audit Logs for the complete ledger."
              action={
                <AppButton variant="secondary" onClick={() => onOpen('Audit Logs')}>
                  View audit logs
                </AppButton>
              }
            />
            {auditState === 'loading' ? (
              <LoadingState compact title="Loading recent activity" description="Reading recent organization events." />
            ) : auditState === 'error' ? (
              <ErrorState
                compact
                title="Recent activity unavailable"
                description="The recent-event summary could not be loaded. The full ledger remains available in Audit Logs."
                action={<AppButton onClick={() => setHrContextReload((value) => value + 1)}>Try again</AppButton>}
              />
            ) : auditEvents.length ? (
              <Timeline
                items={auditEvents.map((event) => ({
                  id: event.id,
                  title: event.action
                    .replaceAll('_', ' ')
                    .toLowerCase()
                    .replace(/^./, (letter) => letter.toUpperCase()),
                  detail: `${event.actor?.employee ? `${event.actor.employee.firstName} ${event.actor.employee.lastName}` : event.actor?.email || 'System'} · ${event.resourceType}`,
                  time: new Date(event.createdAt).toLocaleString(),
                }))}
              />
            ) : (
              <EmptyState compact title="No recent HR activity" description="New governed actions will appear here." />
            )}
          </section>
        </>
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
