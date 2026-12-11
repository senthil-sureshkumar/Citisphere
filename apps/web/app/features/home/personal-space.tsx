'use client';

import { type Profile } from '../workspace/workspace-catalog';
import type { RoleName } from '../workspace/workspace-role';
import {
  ArrowUpRight,
  Award,
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  Clock3,
  Files,
  GraduationCap,
  MessageSquare,
  Plane,
  Target,
  Users,
  WalletCards,
} from 'lucide-react';
import { ApiDashboard } from '../../api';
import { EmployeeHomePage } from '../employee/employee-home';
import { formatStatus } from '../../ui-foundation';

type PersonalSpaceProps = {
  role: RoleName;
  profile: Profile;
  apiDashboard: ApiDashboard;
  open: (view: string) => void;
  refresh: () => Promise<void>;
};

export function PersonalSpace(props: PersonalSpaceProps) {
  if (!props.apiDashboard.personal) return <RoleHomeSpace {...props} />;
  return (
    <EmployeeHomePage
      role={props.role}
      profileName={props.profile.name}
      position={props.profile.position}
      dashboard={props.apiDashboard}
      onOpen={props.open}
      onRefreshDashboard={props.refresh}
    />
  );
}

function RoleHomeSpace({ role, profile, apiDashboard, open }: PersonalSpaceProps) {
  const routes = {
    profile: 'My Profile',
    attendance: 'Attendance',
    leave: 'Leave',
    goals: 'Goals & Performance',
    performance: 'Goals & Performance',
    learning: 'Analytics & Learning',
    pay: 'Payroll & Documents',
    documents: 'Payroll & Documents',
    requests: 'Requests & Activity',
  };
  const personal = apiDashboard?.personal;
  const responsibility = apiDashboard?.responsibility;
  const attendanceLabel =
    personal?.attendanceStatus === 'COMPLETE'
      ? 'Completed today'
      : personal?.attendanceStatus === 'CHECKED_IN'
        ? 'Checked in'
        : 'Not checked in';
  const worked = personal
    ? `${Math.floor(personal.workedMinutes / 60)}h ${personal.workedMinutes % 60}m today`
    : 'Open attendance';
  const agenda = personal
    ? [
        [
          personal.attendanceStatus === 'NOT_STARTED' ? 'Next' : 'Today',
          personal.attendanceStatus === 'NOT_STARTED' ? 'Check in for today' : attendanceLabel,
          'Attendance',
        ],
        [
          'Current',
          `${personal.pendingLeaveRequests} leave request${personal.pendingLeaveRequests === 1 ? '' : 's'} pending`,
          'Time away',
        ],
        [
          'Progress',
          `${personal.activeGoals} active goal${personal.activeGoals === 1 ? '' : 's'} · ${personal.goalProgress}% complete`,
          'Development',
        ],
      ]
    : [];
  const roleArea =
    role === 'HR'
      ? {
          eyebrow: 'My people responsibilities',
          title: 'People Operations at a glance',
          copy: 'Move from your private employee record into the workforce areas you are responsible for.',
          route: 'HR Overview',
          action: 'Open HR Workspace',
          metrics: [
            ['People in scope', String(responsibility?.people ?? '—')],
            ['Requests awaiting review', String(responsibility?.pendingApprovals ?? '—')],
            ['Lifecycle cases', String(responsibility?.lifecycleTasks ?? '—')],
          ],
        }
      : role === 'Executive'
        ? {
            eyebrow: 'My leadership responsibilities',
            title: profile.position.includes('Engineering') ? 'My Department' : 'Executive office',
            copy: profile.position.includes('Engineering')
              ? 'Review Engineering people, capability and delivery signals within your permitted scope.'
              : 'Review organization-wide workforce decisions through your assigned executive perspective.',
            route: 'Executive Overview',
            action: 'Open Executive Workspace',
            metrics: [
              ['People in scope', String(responsibility?.people ?? '—')],
              ['Departments', String(responsibility?.departments ?? '—')],
              ['Decisions due', String(responsibility?.pendingApprovals ?? '—')],
            ],
          }
        : null;
  return (
    <section className="personal-space">
      <div className="personal-welcome">
        <div>
          <p className="panel-kicker">Employee workspace · {profile.position}</p>
          <h2>Good morning, {profile.name.split(' ')[0]}</h2>
          <p>
            Your personal workday stays private and separate from your{' '}
            {role === 'Employee' ? 'employee' : role.toLowerCase()} responsibilities.
          </p>
        </div>
        <button className="button small" onClick={() => open(routes.profile)}>
          View my profile <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="my-day-grid">
        <button onClick={() => open(routes.attendance)}>
          <span className="green">
            <Clock3 size={20} />
          </span>
          <small>Working status</small>
          <b>{personal ? attendanceLabel : 'Open attendance'}</b>
          <em>{worked}</em>
        </button>
        <button onClick={() => open(routes.leave)}>
          <span className="orange">
            <Plane size={20} />
          </span>
          <small>Time away</small>
          <b>{personal ? `${personal.availableLeaveDays} leave days` : 'Open leave'}</b>
          <em>
            {personal
              ? `${personal.pendingLeaveRequests} request${personal.pendingLeaveRequests === 1 ? '' : 's'} pending`
              : 'Review balances'}
          </em>
        </button>
        <button onClick={() => open(routes.goals)}>
          <span className="blue">
            <Target size={20} />
          </span>
          <small>Goal momentum</small>
          <b>{personal ? `${personal.goalProgress}% complete` : 'Open goals'}</b>
          <em>
            {personal
              ? `${personal.activeGoals} active goal${personal.activeGoals === 1 ? '' : 's'}`
              : 'Review progress'}
          </em>
        </button>
        <button onClick={() => open(routes.pay)}>
          <span className="green">
            <WalletCards size={20} />
          </span>
          <small>Latest pay</small>
          <b>
            {personal?.latestPayDate
              ? new Date(personal.latestPayDate).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
              : 'No published payslip'}
          </b>
          <em>Private to you</em>
        </button>
      </div>
      <div className="personal-space-layout">
        <section className="app-panel my-agenda">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">My day</p>
              <h2>Today, at a glance</h2>
            </div>
            <CalendarDays size={20} />
          </div>
          {agenda.map(([time, title, type]) => (
            <button
              key={`${type}-${title}`}
              onClick={() =>
                open(
                  type === 'Attendance'
                    ? routes.attendance
                    : type === 'Time away'
                      ? routes.leave
                      : type === 'Development'
                        ? routes.goals
                        : 'My Space',
                )
              }
            >
              <span>{time}</span>
              <div>
                <b>{title}</b>
                <small>{formatStatus(type)}</small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
          {!agenda.length && (
            <div className="connected-empty">
              <CalendarDays size={22} />
              <b>No personal activity available</b>
              <span>Your current dashboard has no attendance, leave or goal activity to summarize.</span>
            </div>
          )}
        </section>
        <aside className="app-panel personal-quick">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Quick access</p>
              <h2>Everything about me</h2>
            </div>
          </div>
          <div>
            {[
              [routes.performance, 'Reviews & feedback', Award],
              [routes.learning, 'Learning & skills', GraduationCap],
              [routes.documents, 'Documents', Files],
              [routes.requests, 'Ask HR', MessageSquare],
            ].map(([route, label, Icon]) => (
              <button key={String(route)} onClick={() => open(String(route))}>
                <span>
                  <Icon size={18} />
                </span>
                <b>{String(label)}</b>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </aside>
      </div>
      {roleArea && (
        <section className="role-area-bridge app-panel">
          <header>
            <div>
              <p className="panel-kicker">{roleArea.eyebrow}</p>
              <h2>{roleArea.title}</h2>
              <p>{roleArea.copy}</p>
            </div>
            <button className="button small" onClick={() => open(roleArea.route)}>
              {roleArea.action}
              <ArrowUpRight size={15} />
            </button>
          </header>
          <div>
            {roleArea.metrics.map(([label, value], index) => (
              <button key={label} onClick={() => open(roleArea.route)}>
                <span className={['blue', 'green', 'orange'][index]}>
                  {index === 0 ? <Users size={18} /> : index === 1 ? <Building2 size={18} /> : <Bell size={18} />}
                </span>
                <small>{label}</small>
                <b>{value}</b>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
