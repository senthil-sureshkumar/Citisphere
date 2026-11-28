'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowUpRight,
  Award,
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Files,
  GraduationCap,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  Plane,
  RefreshCw,
  Search,
  ShieldAlert,
  Target,
  UserPlus,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { ApiDashboard, ApiSession, apiGet, apiRequest, clearStoredSession } from './api';
import { EmployeeHomePage } from './employee-home';
import { routeForView, viewFromRoute } from './feature-registry';
import { RoleOverview } from './role-overview';
import { PearlDateInput } from './pearl-controls';
import { WorkspaceSidebar } from './workspace-sidebar';
import { RecruitmentDemandPage, WorkspaceSectionTabs } from './workspace-sections';
import { AuditLogsPage } from './audit-logs';
import { AppButton, ErrorState } from './ui-foundation';

const workflowLoading = () => (
  <div className="connected-empty">
    <span className="live-spinner" />
    <b>Loading workspace module</b>
  </div>
);
const LiveWorkflowPage = dynamic(() => import('./live-workflows').then((module) => module.LiveWorkflowPage), {
  loading: workflowLoading,
});
const ScenarioPlanningPage = dynamic(
  () => import('./scenario-planning').then((module) => module.ScenarioPlanningPage),
  { loading: workflowLoading },
);
const WorkforcePlanningPage = dynamic(
  () => import('./workforce-planning').then((module) => module.WorkforcePlanningPage),
  { loading: workflowLoading },
);

import {
  type Profile,
  executivePersonas,
  icons,
  navGroups,
  personalNavigation,
  roleProfiles,
  searchItemsFor,
} from './workspace-catalog';
import type { RoleName } from './workspace-role';
import { tenantColor } from './brand-color';

const personalSecondaryRoutes: Record<RoleName, string[]> = {
  Employee: [
    'Security',
    'Goals',
    'Performance',
    'Learning',
    'Documents',
    'Requests',
    'Policies',
    'My Expenses',
    'My Assets',
  ],
  HR: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
  Executive: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
};

const hrSecondaryRoutes = [
  'Recruitment',
  'Onboarding',
  'Attendance & Leave',
  'Assets & Expenses',
  'Payroll & Compensation',
  'HR Operations',
  'Employee Relations',
  'Policies & Compliance',
  'Engagement',
  'Offboarding',
];

function SearchDialog({
  role,
  lens,
  query,
  setQuery,
  onClose,
  onChoose,
}: {
  role: RoleName;
  lens: 'personal' | 'role';
  query: string;
  setQuery: (value: string) => void;
  onClose: () => void;
  onChoose: (item: { title: string; type: string; target: string }) => void;
}) {
  const items = useMemo(() => searchItemsFor(role, lens), [role, lens]);
  const [selected, setSelected] = useState(0);
  const normalized = query.trim().toLowerCase();
  const results = (
    normalized
      ? items.filter((item) => `${item.title} ${item.subtitle} ${item.type}`.toLowerCase().includes(normalized))
      : items
  ).slice(0, 12);
  function keys(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((index) => Math.min(index + 1, Math.max(0, results.length - 1)));
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((index) => Math.max(index - 1, 0));
    }
    if (event.key === 'Enter' && results[selected]) {
      event.preventDefault();
      onChoose(results[selected]);
    }
  }
  return (
    <div
      className="search-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="global-search" role="dialog" aria-modal="true" aria-label="Search CitiSphere">
        <header>
          <Search size={21} />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={keys}
            placeholder={`Search ${role === 'Employee' || lens === 'personal' ? 'My Space' : role === 'HR' ? 'People Operations' : 'Organization'}`}
          />
          <kbd>ESC</kbd>
          <button aria-label="Close search" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="search-meta">
          <span>{results.length} results</span>
          <span>{lens === 'personal' ? 'Personal access' : `Role-aware access · ${role}`}</span>
        </div>
        <div className="search-results">
          {results.length ? (
            results.map((item, index) => (
              <button
                key={`${item.type}-${item.title}-${index}`}
                className={selected === index ? 'selected' : ''}
                onMouseEnter={() => setSelected(index)}
                onClick={() => onChoose(item)}
              >
                <span className="page">
                  <LayoutDashboard size={17} />
                </span>
                <div>
                  <b>{item.title}</b>
                  <small>{item.subtitle}</small>
                </div>
                <em>{item.type}</em>
                <ChevronRight size={17} />
              </button>
            ))
          ) : (
            <div className="search-empty">
              <Search size={24} />
              <b>No matching results</b>
              <p>Try an employee, feature, document, request or report.</p>
            </div>
          )}
        </div>
        <footer>
          <span>
            <kbd>↑↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> open result
          </span>
          <span>
            <kbd>/</kbd> search anywhere
          </span>
        </footer>
      </section>
    </div>
  );
}

type PersonalSpaceProps = {
  role: RoleName;
  profile: Profile;
  apiDashboard: ApiDashboard;
  open: (view: string) => void;
  refresh: () => Promise<void>;
};

function PersonalSpace(props: PersonalSpaceProps) {
  if (!props.apiDashboard.personal) return <LegacyPersonalSpace {...props} />;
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

function LegacyPersonalSpace({ role, profile, apiDashboard, open }: PersonalSpaceProps) {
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
                <small>{type}</small>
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

function SupportPage({ role, persona }: { role: RoleName; persona: string }) {
  const [helpQuery, setHelpQuery] = useState('');
  const [selectedGuide, setSelectedGuide] = useState('Getting started');
  const [supportOpen, setSupportOpen] = useState(false);
  const guides = [
    {
      title: 'Getting started',
      copy: 'Learn your workspace in five minutes.',
      steps: [
        'Choose the workspace module you need from the left navigation.',
        'Use global search or press / to find pages and permitted records.',
        'Complete a workflow and confirm the resulting status in its API-backed activity or history view.',
      ],
    },
    {
      title: 'Roles and scope',
      copy: 'Understand permission-aware access.',
      steps: [
        'Employees can access only their own profile and self-service records.',
        'HR can operate the full employee lifecycle for the organization.',
        'Executives receive aggregated insight; department heads stay inside their assigned department.',
      ],
    },
    {
      title: 'HRM workflows',
      copy: 'Run employee lifecycle processes.',
      steps: [
        'Recruit candidates and move accepted hires into onboarding.',
        'Review attendance, leave and payroll controls from their operational queues.',
        'Use performance, learning, engagement and offboarding workspaces for the remaining lifecycle.',
      ],
    },
    {
      title: 'Privacy and analytics',
      copy: 'Understand responsible workforce insight.',
      steps: [
        'Sensitive pay and wellbeing information stays restricted by role.',
        'Executive analytics use aggregated signals instead of private review detail.',
        'Workforce insights show scoped evidence and do not make employment decisions automatically.',
      ],
    },
    {
      title: 'Payroll and compensation',
      copy: 'Validate inputs, exceptions and approvals.',
      steps: [
        'Open Payroll & Compensation and review the readiness controls.',
        'Resolve employee changes, attendance inputs and variable-pay approvals in order.',
        'Prepare the reconciliation report before routing the run to Finance.',
      ],
    },
    {
      title: 'Reports and exports',
      copy: 'Prepare role-aware reports and scoped exports.',
      steps: [
        'Open Reports or choose an export action from a connected module.',
        'Select the permitted fields, output type and delivery date.',
        'Confirm exported values match the selected scope and date range.',
      ],
    },
    {
      title: 'Employee self-service',
      copy: 'Manage profile, leave, pay and requests.',
      steps: [
        'Use My Profile to review employment details and privacy preferences.',
        'Use Leave to check balances, policy guidance and request status.',
        'Use Pay & Benefits for private payslips, benefits and tax documents.',
      ],
    },
    {
      title: 'Troubleshooting',
      copy: 'Resolve common workspace issues quickly.',
      steps: [
        'Use Refresh in the workspace header to reload the current view.',
        'If data appears stale, refresh the workspace and confirm the current organizational scope.',
        'Contact support with the page, task and expected result if the issue continues.',
      ],
    },
  ];
  const filteredGuides = guides.filter((guide) =>
    `${guide.title} ${guide.copy} ${guide.steps.join(' ')}`.toLowerCase().includes(helpQuery.trim().toLowerCase()),
  );
  const guide = guides.find((item) => item.title === selectedGuide) || guides[0];
  return (
    <section className="page-surface narrow-page help-center">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Help center</p>
          <h2>How can we help?</h2>
          <p>Search practical guidance, follow a walkthrough or review the available support channel.</p>
        </div>
        <button className="button small" onClick={() => setSupportOpen(true)}>
          Support information
        </button>
      </div>
      <div className="help-hero">
        <Search size={18} />
        <input
          aria-label="Search help"
          value={helpQuery}
          onChange={(event) => setHelpQuery(event.target.value)}
          placeholder="Search guides, features and common questions"
        />
      </div>
      {filteredGuides.length ? (
        <div className="help-layout">
          <div className="help-grid">
            {filteredGuides.map((item) => (
              <button
                key={item.title}
                className={selectedGuide === item.title ? 'active' : ''}
                onClick={() => setSelectedGuide(item.title)}
              >
                <span>
                  <CircleHelp size={22} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <i>{selectedGuide === item.title ? 'Reading now' : 'Read guide →'}</i>
              </button>
            ))}
          </div>
          <article className="help-guide">
            <div>
              <p className="panel-kicker">Step-by-step guide</p>
              <h3>{guide.title}</h3>
              <p>{guide.copy}</p>
            </div>
            <ol>
              {guide.steps.map((step, index) => (
                <li key={step}>
                  <span>{index + 1}</span>
                  <p>{step}</p>
                </li>
              ))}
            </ol>
            <footer>
              <ShieldAlert size={17} />
              <span>
                This guide is tailored to your {role}
                {role === 'Executive' ? ` · ${persona}` : ''} access.
              </span>
            </footer>
          </article>
        </div>
      ) : (
        <div className="connected-empty">
          <Search size={24} />
          <b>No matching guides</b>
          <span>Try “payroll”, “roles”, “privacy” or “getting started”.</span>
        </div>
      )}
      {supportOpen && (
        <div className="support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-title">
          <header>
            <div>
              <p className="panel-kicker">CitiSphere support</p>
              <h3 id="support-title">Support information</h3>
            </div>
            <button aria-label="Close support form" onClick={() => setSupportOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <div className="support-success">
            <CircleHelp size={24} />
            <h4>Support delivery is not configured</h4>
            <p>
              This local build does not send support requests. Contact the project maintainer directly and include the
              page, task and result you expected.
            </p>
            <button className="button small" onClick={() => setSupportOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

type InviteRecord = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  employeeNumber: string;
  jobTitle: string;
  roleCode: string;
  scopeType: string;
  status: string;
  expiresAt: string;
  department?: { name: string } | null;
  delivery: { status: string; attempts: number; lastError?: string | null; sentAt?: string | null };
  activationUrl?: string;
};
type ImportPreviewRow = {
  row: number;
  email: string;
  firstName: string;
  lastName: string;
  employeeNumber: string;
  jobTitle: string;
  roleCode: string;
  scopeType: string;
  departmentCode: string;
  departmentId: string;
  departmentName: string;
  teamCode: string;
  teamName: string;
  managerEmail: string;
  joinedAt: string;
  warnings: string[];
  errors: string[];
};

type ImportPreview = {
  total: number;
  valid: number;
  invalid: number;
  warnings: number;
  rows: ImportPreviewRow[];
};
type AccessUser = {
  id: string;
  email: string;
  status: string;
  employee: {
    id: string;
    employeeNumber: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
    departmentId: string | null;
    department?: { id: string; name: string } | null;
  };
  assignments: Array<{
    role: string;
    scope: string;
    departmentId: string | null;
    department?: { id: string; name: string } | null;
  }>;
};

function CompanyAccessPage({ session }: { session: ApiSession }) {
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [accessUsers, setAccessUsers] = useState<AccessUser[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [message, setMessage] = useState('');
  const [activationLink, setActivationLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    employeeNumber: '',
    jobTitle: '',
    roleCode: 'EMPLOYEE',
    scopeType: 'SELF',
    departmentId: '',
    joinedAt: new Date().toISOString().slice(0, 10),
  });
  const [accessForm, setAccessForm] = useState({
    userId: '',
    roleCode: 'EMPLOYEE',
    scopeType: 'SELF',
    departmentId: '',
  });
  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [invitationRows, departmentRows, accessRows] = await Promise.all([
        apiGet<InviteRecord[]>('/invitations', session.accessToken),
        apiGet<Array<{ id: string; name: string; code?: string }>>('/organization/departments', session.accessToken),
        apiGet<AccessUser[]>('/invitations/users/access', session.accessToken),
      ]);
      setInvites(invitationRows);
      setDepartments(departmentRows);
      setAccessUsers(accessRows);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load company access');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setActivationLink('');
    try {
      const result = await apiRequest<InviteRecord>(
        '/invitations',
        { method: 'POST', body: JSON.stringify(form) },
        session.accessToken,
      );
      if (result.activationUrl) setActivationLink(result.activationUrl);
      setMessage(`Invitation queued for ${result.email}.`);
      setForm({
        ...form,
        email: '',
        firstName: '',
        lastName: '',
        employeeNumber: '',
        jobTitle: '',
        joinedAt: new Date().toISOString().slice(0, 10),
      });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Invitation failed');
    } finally {
      setLoading(false);
    }
  }
  async function action(id: string, type: 'resend' | 'revoke') {
    setLoading(true);
    try {
      if (type === 'resend') {
        const result = await apiRequest<InviteRecord>(
          `/invitations/${id}/resend`,
          { method: 'POST' },
          session.accessToken,
        );
        if (result.activationUrl) setActivationLink(result.activationUrl);
        setMessage('A fresh one-time activation email was queued.');
      } else {
        await apiRequest(`/invitations/${id}`, { method: 'DELETE' }, session.accessToken);
        setMessage('Invitation revoked.');
      }
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update invitation');
    } finally {
      setLoading(false);
    }
  }
  async function chooseCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 100_000) {
      setMessage('CSV files must be 100 KB or smaller.');
      event.target.value = '';
      return;
    }
    try {
      const content = await file.text();
      setCsv(content);
      setFileName(file.name);
      setPreview(null);
      setMessage('CSV ready to preview.');
    } catch {
      setMessage('Unable to read this CSV file.');
    }
  }
  async function previewCsv() {
    if (!csv.trim()) return;
    setLoading(true);
    setMessage('');
    try {
      const result = await apiRequest<ImportPreview>(
        '/invitations/import/preview',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setPreview(result);
      setMessage(`${result.valid} of ${result.total} rows are ready to import.`);
    } catch (error) {
      setPreview(null);
      setMessage(error instanceof Error ? error.message : 'CSV preview failed');
    } finally {
      setLoading(false);
    }
  }
  async function importCsv() {
    if (!csv.trim() || !preview?.valid) return;
    setLoading(true);
    try {
      const result = await apiRequest<{ invited: number; failed: number }>(
        '/invitations/import',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setMessage(`${result.invited} employees invited · ${result.failed} rows need review.`);
      setCsv('');
      setFileName('');
      setPreview(null);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'CSV import failed');
    } finally {
      setLoading(false);
    }
  }
  function chooseAccessUser(userId: string) {
    const user = accessUsers.find((item) => item.id === userId);
    const assignment =
      user?.assignments.find((item) => item.role === 'HR' || item.role === 'EXECUTIVE') ??
      user?.assignments.find((item) => item.role === 'EMPLOYEE');
    setAccessForm({
      userId,
      roleCode: assignment?.role ?? 'EMPLOYEE',
      scopeType: assignment?.scope ?? 'SELF',
      departmentId: assignment?.departmentId ?? user?.employee.departmentId ?? '',
    });
  }
  async function updateAccess(event: React.FormEvent) {
    event.preventDefault();
    if (!accessForm.userId) return;
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(
        `/invitations/users/${accessForm.userId}/access`,
        {
          method: 'PUT',
          body: JSON.stringify({
            roleCode: accessForm.roleCode,
            scopeType: accessForm.scopeType,
            departmentId: accessForm.scopeType === 'DEPARTMENT' ? accessForm.departmentId : undefined,
          }),
        },
        session.accessToken,
      );
      setMessage('Account authority updated. Existing sessions were revoked so the new scope applies on next login.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update account authority');
    } finally {
      setLoading(false);
    }
  }
  function downloadTemplate() {
    const departmentCode = departments.find((item) => item.code)?.code || 'ENG';
    const content = [
      'email,firstName,lastName,employeeNumber,jobTitle,departmentCode,teamCode,managerEmail,joiningDate',
      `ava@company.com,Ava,Thomas,EMP-104,Designer,${departmentCode},,,2026-11-01`,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'citisphere-employee-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
  if (loadFailed && !invites.length && !departments.length)
    return (
      <ErrorState
        title="Company access could not be loaded"
        description={message || 'Invitations and authorized departments are temporarily unavailable.'}
        action={<AppButton onClick={() => void load()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface company-access-page">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Invite-only access</p>
          <h2>Company access</h2>
          <p>
            Invite employees securely, track email delivery and keep every account inside its assigned role and scope.
          </p>
        </div>
        <span className="access-security-chip">
          <ShieldAlert size={17} /> Single-use links · 72 hours
        </span>
      </div>
      <div className="company-access-grid">
        <form className="invite-form-card" onSubmit={invite}>
          <h3>Invite an employee</h3>
          <div className="field-pair">
            <label>
              First name
              <input
                value={form.firstName}
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                required
              />
            </label>
            <label>
              Last name
              <input
                value={form.lastName}
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Work email
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </label>
          <div className="field-pair">
            <label>
              Employee number
              <input
                value={form.employeeNumber}
                onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })}
                required
              />
            </label>
            <label>
              Job title
              <input
                value={form.jobTitle}
                onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Department
            <select
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Joining date
            <PearlDateInput
              value={form.joinedAt}
              onValueChange={(joinedAt) => setForm({ ...form, joinedAt })}
              required
            />
          </label>
          <div className="field-pair">
            <label>
              Role
              <select
                value={form.roleCode}
                onChange={(event) => {
                  const roleCode = event.target.value;
                  setForm({ ...form, roleCode, scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : 'ORGANIZATION' });
                }}
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="HR">HR administrator</option>
                <option value="EXECUTIVE">Executive</option>
              </select>
            </label>
            <label>
              Data scope
              <select
                value={form.scopeType}
                onChange={(event) => setForm({ ...form, scopeType: event.target.value })}
                disabled={form.roleCode !== 'EXECUTIVE'}
              >
                <option value="SELF">Own records</option>
                <option value="DEPARTMENT">Selected department</option>
                <option value="ORGANIZATION">Whole organization</option>
              </select>
            </label>
          </div>
          <button className="button small" disabled={loading}>
            Create invitation & send email →
          </button>
          {message && <div className="auth-message">{message}</div>}
          {activationLink && (
            <a className="dev-activation-link" href={activationLink}>
              Open local activation link →
            </a>
          )}
        </form>
        <section className="bulk-invite-card">
          <div className="bulk-import-heading">
            <div>
              <h3>Bulk invite by CSV</h3>
              <p>
                Upload up to 200 employees, review every row, then provision Employee + Self access. Leadership access
                is assigned separately below.
              </p>
            </div>
            <button type="button" className="secondary-action" onClick={downloadTemplate}>
              Download template
            </button>
          </div>
          <div className="csv-format-note">
            <b>Required columns</b>
            <code>
              email, firstName, lastName, employeeNumber, jobTitle, departmentCode, teamCode, managerEmail, joiningDate
            </code>
            <span>Use department codes shown in Organization → Departments.</span>
          </div>
          <label className="csv-file-control">
            <span>{fileName || 'Choose employee CSV'}</span>
            <small>{fileName ? 'Select another file' : 'CSV only · maximum 100 KB'}</small>
            <input type="file" accept=".csv,text/csv" onChange={chooseCsv} />
          </label>
          <button type="button" onClick={previewCsv} disabled={loading || !csv.trim()}>
            Preview and check file
          </button>
          {preview && (
            <div className="import-preview">
              <div className="import-preview-summary">
                <span>
                  <b>{preview.total}</b>Total rows
                </span>
                <span className="valid">
                  <b>{preview.valid}</b>Ready
                </span>
                <span className={preview.invalid ? 'invalid' : ''}>
                  <b>{preview.invalid}</b>Need attention
                </span>
                <span>
                  <b>{preview.warnings}</b>Warnings
                </span>
              </div>
              <div className="import-preview-table" role="region" aria-label="CSV import preview" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Team / manager</th>
                      <th>Joining</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.row} className={row.errors.length ? 'has-error' : ''}>
                        <td>{row.row}</td>
                        <td>
                          <b>
                            {row.firstName} {row.lastName}
                          </b>
                          <small>
                            {row.email} · {row.employeeNumber}
                          </small>
                        </td>
                        <td>{row.departmentName || row.departmentCode || '—'}</td>
                        <td>
                          {row.teamName || 'No team'} · {row.managerEmail || 'No manager'}
                        </td>
                        <td>{row.joinedAt || 'Import date'}</td>
                        <td>
                          {row.errors.length ? (
                            <span className="row-errors">{row.errors.join(' · ')}</span>
                          ) : row.warnings.length ? (
                            <span className="row-valid">Ready · {row.warnings.join(' · ')}</span>
                          ) : (
                            <span className="row-valid">
                              <CheckCircle2 size={15} /> Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="button import-confirm"
                onClick={importCsv}
                disabled={loading || preview.valid === 0}
              >
                Import {preview.valid} {preview.valid === 1 ? 'employee' : 'employees'} and send invitations →
              </button>
            </div>
          )}
        </section>
      </div>
      <form className="invite-form-card company-access-authority" onSubmit={updateAccess}>
        <div>
          <p className="panel-kicker">Leadership assignment</p>
          <h3>Account authority</h3>
          <p>
            Keep employment records in People. Grant HR, organization-executive or department-executive authority here.
          </p>
        </div>
        <label>
          Employee account
          <select value={accessForm.userId} onChange={(event) => chooseAccessUser(event.target.value)} required>
            <option value="">Choose employee</option>
            {accessUsers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.employee.firstName} {item.employee.lastName} · {item.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Authority
          <select
            value={accessForm.roleCode}
            onChange={(event) => {
              const roleCode = event.target.value;
              setAccessForm({
                ...accessForm,
                roleCode,
                scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : roleCode === 'HR' ? 'ORGANIZATION' : 'DEPARTMENT',
              });
            }}
          >
            <option value="EMPLOYEE">Employee · Self</option>
            <option value="HR">HR · Organization</option>
            <option value="EXECUTIVE">Executive</option>
          </select>
        </label>
        {accessForm.roleCode === 'EXECUTIVE' && (
          <label>
            Executive scope
            <select
              value={accessForm.scopeType}
              onChange={(event) => setAccessForm({ ...accessForm, scopeType: event.target.value })}
            >
              <option value="DEPARTMENT">Department (HOD)</option>
              <option value="ORGANIZATION">Organization (CEO)</option>
            </select>
          </label>
        )}
        {accessForm.scopeType === 'DEPARTMENT' && (
          <label>
            Authorized department
            <select
              value={accessForm.departmentId}
              onChange={(event) => setAccessForm({ ...accessForm, departmentId: event.target.value })}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <AppButton disabled={loading || !accessForm.userId}>Save authority</AppButton>
      </form>
      <section className="invitation-list">
        <header>
          <div>
            <h3>Invitation activity</h3>
            <p>
              {invites.filter((item) => item.status === 'PENDING').length} awaiting activation ·{' '}
              {invites.filter((item) => item.delivery.status === 'SENT').length} delivered
            </p>
          </div>
          <button onClick={() => load()}>Refresh</button>
        </header>
        {invites.length ? (
          invites.map((item) => (
            <article key={item.id}>
              <span className={`invite-status ${item.status.toLowerCase()}`}>
                <Mail size={17} />
              </span>
              <div>
                <b>
                  {item.firstName} {item.lastName}
                </b>
                <small>
                  {item.email} · {item.jobTitle}
                </small>
                <em>
                  {item.roleCode} ·{' '}
                  {item.scopeType === 'DEPARTMENT'
                    ? item.department?.name
                    : item.scopeType === 'SELF'
                      ? 'Self'
                      : 'Organization'}{' '}
                  · Email {item.delivery.status.toLowerCase()}
                </em>
              </div>
              <strong>{item.status}</strong>
              <time>Expires {new Date(item.expiresAt).toLocaleString()}</time>
              {['PENDING', 'EXPIRED', 'REVOKED'].includes(item.status) && (
                <div>
                  <button onClick={() => action(item.id, 'resend')}>
                    {item.status === 'REVOKED' ? 'Reissue' : 'Resend'}
                  </button>
                  {item.status === 'PENDING' && <button onClick={() => action(item.id, 'revoke')}>Revoke</button>}
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="connected-empty">
            <UserPlus size={24} />
            <b>No invitations yet</b>
            <span>Invite one employee or import a CSV to begin.</span>
          </div>
        )}
      </section>
    </section>
  );
}

export default function AccessibleWorkspace({
  initialRole,
  initialPersona = 'CEO',
  apiSession,
  onHome,
}: {
  initialRole: string;
  initialPersona?: string;
  apiSession: ApiSession;
  onHome: () => void;
}) {
  const role = (['Employee', 'HR', 'Executive'].includes(initialRole) ? initialRole : 'HR') as RoleName;
  const baseProfile = useMemo(
    () => (role === 'Executive' ? executivePersonas[initialPersona] || executivePersonas.CEO : roleProfiles[role]),
    [role, initialPersona],
  );
  const [branding, setBranding] = useState({ name: apiSession.user.organizationSlug, primaryColor: '#4f46e5' });
  const [liveIdentity, setLiveIdentity] = useState<{ firstName: string; lastName: string; jobTitle: string } | null>(
    null,
  );
  const profile: Profile = useMemo(() => {
    const sessionDisplayName = apiSession.user.email.split('@')[0] || 'Signed-in user';
    const name = liveIdentity ? `${liveIdentity.firstName} ${liveIdentity.lastName}` : sessionDisplayName;
    return {
      ...baseProfile,
      name,
      initials: liveIdentity
        ? `${liveIdentity.firstName[0] ?? ''}${liveIdentity.lastName[0] ?? ''}`
        : sessionDisplayName.slice(0, 2).toUpperCase(),
      position: liveIdentity?.jobTitle || baseProfile.position,
    };
  }, [apiSession.user.email, baseProfile, liveIdentity]);
  const activeAssignment = apiSession.user.assignments.find((assignment) => assignment.role === role.toUpperCase());
  const scopeLabel =
    role === 'Employee' || activeAssignment?.scope === 'SELF'
      ? 'Personal records'
      : activeAssignment?.scope === 'DEPARTMENT'
        ? 'Your authorized department'
        : 'Entire organization';
  const defaultView = role === 'Employee' ? 'Home' : role === 'HR' ? 'HR Overview' : 'Executive Overview';
  const [active, setActive] = useState(defaultView);
  const [decisionTarget, setDecisionTarget] = useState<
    | { view: 'Scenarios'; id?: string }
    | { view: 'Workforce Plans'; id?: string; scenarioId?: string }
    | { view: 'Recruitment Demand'; id?: string }
    | null
  >(null);
  const [hrSectionTarget, setHrSectionTarget] = useState<string | undefined>();
  const [restrictedView, setRestrictedView] = useState('');
  const [workspaceLens, setWorkspaceLens] = useState<'personal' | 'role'>(role === 'Employee' ? 'personal' : 'role');
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const mainScroll = useRef<HTMLElement>(null);
  const [apiDashboard, setApiDashboard] = useState<ApiDashboard | null>(null);
  const [apiUnread, setApiUnread] = useState<number | null>(null);
  const [apiState, setApiState] = useState<'loading' | 'connected' | 'failed'>('loading');
  const apiConnected = apiState === 'connected';
  const unreadCount = apiUnread ?? 0;
  useEffect(() => {
    // Must match the stylesheet: the sidebar only becomes an off-canvas drawer at 820px and below. A wider JS
    // breakpoint marks a visible sidebar `inert`, which silently swallows every click on it.
    const media = window.matchMedia('(max-width: 820px)');
    function sync() {
      setIsMobile(media.matches);
    }
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  // Notifications, the signed-in person and the branding only decorate the workspace. When one of them cannot be
  // loaded the workspace still opens, says which part is unavailable and offers a retry. A 401 still ends the
  // session in the API client, so an expired sign-in returns to sign-in as before.
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const loadSecondary = useCallback(
    async (isCurrent: () => boolean) => {
      const [notifications, me, brand] = await Promise.allSettled([
        apiGet<Array<{ readAt: string | null }>>('/notifications', apiSession.accessToken),
        apiGet<{ employee: { firstName: string; lastName: string; jobTitle: string } | null }>(
          '/me',
          apiSession.accessToken,
        ),
        apiGet<{ name: string; primaryColor: string }>('/organization/branding', apiSession.accessToken),
      ]);
      if (!isCurrent()) return;
      const missing: string[] = [];
      if (notifications.status === 'fulfilled') setApiUnread(notifications.value.filter((item) => !item.readAt).length);
      else {
        setApiUnread(null);
        missing.push('Notifications');
      }
      if (me.status === 'fulfilled') setLiveIdentity(me.value.employee);
      else missing.push('Your profile');
      if (brand.status === 'fulfilled') setBranding(brand.value);
      else missing.push('Company branding');
      setUnavailable(missing);
    },
    [apiSession.accessToken],
  );
  useEffect(() => {
    let active = true;
    setApiState('loading');
    void loadSecondary(() => active);
    apiGet<ApiDashboard>(`/dashboard?workspace=${role.toUpperCase()}`, apiSession.accessToken)
      .then((dashboard) => {
        if (!active) return;
        setApiDashboard(dashboard);
        setApiState('connected');
      })
      .catch(() => {
        if (active) setApiState('failed');
      });
    return () => {
      active = false;
    };
  }, [apiSession, role, loadSecondary]);
  useEffect(() => {
    if (menu && isMobile) (navigation.current?.querySelector('button') as HTMLButtonElement | null)?.focus();
  }, [menu, isMobile]);
  useEffect(() => {
    if (mainScroll.current) mainScroll.current.scrollTop = 0;
  }, [active, workspaceLens]);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setMenu(false);
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, []);
  const personalPrimary = role === 'Employee' ? personalNavigation.Employee : personalNavigation.Shared;
  const roleGroups = useMemo(() => (role === 'Employee' ? [navGroups.Employee[0]] : navGroups[role].slice(1)), [role]);
  const rolePrimary = useMemo(() => roleGroups.flatMap((group) => group.items), [roleGroups]);
  const personalRoutes = useMemo(
    () => navGroups[role][0].items.concat(personalPrimary, personalSecondaryRoutes[role]),
    [role, personalPrimary],
  );
  useEffect(() => {
    const secondaryRoutes = [...personalSecondaryRoutes[role], ...(role === 'HR' ? hrSecondaryRoutes : [])];
    const valid = Array.from(
      new Set(
        navGroups[role]
          .flatMap((group) => group.items)
          .concat(personalPrimary, rolePrimary, secondaryRoutes, ['Notifications', 'Help center']),
      ),
    );
    function sync() {
      const parts = window.location.hash.split('/');
      if (parts[0] !== `#workspace`) {
        onHome();
        return;
      }
      if (parts[1] === role.toLowerCase()) {
        const start = role === 'Executive' ? 3 : 2;
        const requested = decodeURIComponent(parts.slice(start).join('/'));
        const view = viewFromRoute(requested, valid);
        if (requested && !view) {
          setRestrictedView(requested);
          setActive(defaultView);
          return;
        }
        setRestrictedView('');
        const next = view || defaultView;
        setActive(next);
        if (role !== 'Employee' && !['Notifications', 'Help center'].includes(next))
          setWorkspaceLens(personalRoutes.includes(next) ? 'personal' : 'role');
      }
    }
    const initial = window.setTimeout(sync, 0);
    window.addEventListener('popstate', sync);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', sync);
    };
  }, [role, defaultView, onHome, personalPrimary, rolePrimary, personalRoutes]);
  function notify(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(''), 1500);
  }
  function open(view: string, recordId?: string, sourceScenarioId?: string) {
    const nextDecisionTarget =
      view === 'Scenarios'
        ? { view: 'Scenarios' as const, id: recordId }
        : view === 'Workforce Plans'
          ? { view: 'Workforce Plans' as const, id: recordId, scenarioId: sourceScenarioId }
          : view === 'Recruitment Demand'
            ? { view: 'Recruitment Demand' as const, id: recordId }
            : null;
    const hrSections: Record<string, [string, string]> = {
      Recruitment: ['Talent', 'recruitment'],
      Onboarding: ['Talent', 'onboarding'],
      Performance: ['Talent', 'performance'],
      Learning: ['Talent', 'learning'],
      Engagement: ['Talent', 'engagement'],
      Offboarding: ['Talent', 'offboarding'],
      'Payroll & Compensation': ['Operations', 'payroll'],
      Documents: ['Operations', 'documents'],
      'HR Operations': ['Operations', 'email'],
      'Employee Relations': ['Operations', 'relations'],
      Benefits: ['Operations', 'benefits'],
      'Assets & Expenses': ['Operations', 'assets'],
      Insights: ['Insights & Reports', 'insights'],
      Reports: ['Insights & Reports', 'reports'],
      'Organization Structure': ['Administration', 'organization'],
      'Policies & Compliance': ['Administration', 'policies'],
      'Company Access': ['Administration', 'access'],
      'Audit Logs': ['Administration', 'audit'],
      Settings: ['Administration', 'settings'],
    };
    const section = role === 'HR' ? hrSections[view] : undefined;
    setHrSectionTarget(section?.[1]);
    const canonicalView =
      role === 'HR' && ['Scenarios', 'Workforce Plans', 'Recruitment Demand'].includes(view)
        ? 'Planning'
        : (section?.[0] ?? view);
    setDecisionTarget(nextDecisionTarget);
    setRestrictedView('');
    if (role !== 'Employee' && !['Notifications', 'Help center'].includes(canonicalView))
      setWorkspaceLens(personalRoutes.includes(canonicalView) ? 'personal' : 'role');
    setActive(canonicalView);
    setMenu(false);
    const personaPath = role === 'Executive' ? `/${encodeURIComponent(initialPersona)}` : '';
    window.history.pushState(
      { view: canonicalView },
      '',
      `#workspace/${role.toLowerCase()}${personaPath}/${routeForView(canonicalView)}`,
    );
  }
  async function refreshWorkspace() {
    setApiState('loading');
    try {
      const dashboard = await apiGet<ApiDashboard>(
        `/dashboard?workspace=${role.toUpperCase()}`,
        apiSession.accessToken,
      );
      setApiDashboard(dashboard);
      setApiState('connected');
      void loadSecondary(() => true);
      notify('Live workspace data refreshed');
    } catch {
      // Keep what is already on screen; only a workspace that never loaded falls back to the full-page message.
      if (apiDashboard) {
        setApiState('connected');
        notify('Live workspace data could not be refreshed. Your last loaded data is still shown.');
      } else setApiState('failed');
    }
  }
  async function leaveWorkspace() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' }, apiSession.accessToken);
    } catch {
    } finally {
      clearStoredSession();
      onHome();
    }
  }
  const isOverview = active === defaultView;
  const liveViews = [
    'My Work',
    'My Profile',
    'My Analytics',
    'Analytics',
    'Security',
    'My Attendance',
    'Attendance',
    'My Leave',
    'Leave',
    'My Goals',
    'Goals',
    'My Performance',
    'Performance',
    'My Learning',
    'Learning',
    'My Pay & Benefits',
    'My Payroll',
    'Payroll',
    'My Expenses',
    'My Assets',
    'My Documents',
    'Documents',
    'People',
    'Organization Structure',
    'Departments',
    'Settings',
    'Recruitment',
    'Onboarding',
    'Attendance & Leave',
    'Assets & Expenses',
    'Payroll & Compensation',
    'Pay & Benefits',
    'Talent',
    'Offboarding',
    'Requests',
    'My Requests',
    'HR Operations',
    'Employee Relations',
    'Policies',
    'Policies & Compliance',
    'Engagement',
    'Experience',
    'My Team',
    'Workforce',
    'Workforce Intelligence',
    'Insights',
    'Workload',
    'Workforce Planning',
    'Reports',
    'Audit Logs',
    'Compensation',
    'Hiring',
    'Scenario Planning',
    'Risk & Forecasting',
  ];
  const personalView = (view: string) => (role === 'Employee' ? view : `My ${view}`);
  function renderConsolidatedView() {
    if (active === 'Goals & Performance')
      return (
        <WorkspaceSectionTabs
          label="Goals and performance"
          tabs={[
            {
              id: 'goals',
              label: 'Goals',
              content: <LiveWorkflowPage view={personalView('Goals')} role={role} onOpen={open} />,
            },
            {
              id: 'performance',
              label: 'Performance',
              content: <LiveWorkflowPage view={personalView('Performance')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Analytics & Learning')
      return (
        <WorkspaceSectionTabs
          label="Analytics and learning"
          tabs={[
            {
              id: 'analytics',
              label: 'Analytics',
              content: <LiveWorkflowPage view={personalView('Analytics')} role={role} onOpen={open} />,
            },
            {
              id: 'learning',
              label: 'Learning',
              content: <LiveWorkflowPage view={personalView('Learning')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Payroll & Documents')
      return (
        <WorkspaceSectionTabs
          label="Payroll and documents"
          tabs={[
            {
              id: 'payroll',
              label: 'Payroll',
              content: <LiveWorkflowPage view={personalView('Payroll')} role={role} onOpen={open} />,
            },
            {
              id: 'documents',
              label: 'Documents',
              content: <LiveWorkflowPage view={personalView('Documents')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Requests & Activity')
      return (
        <WorkspaceSectionTabs
          label="Requests and activity"
          tabs={[
            {
              id: 'requests',
              label: 'Requests',
              content: <LiveWorkflowPage view={personalView('Requests')} role={role} onOpen={open} />,
            },
            {
              id: 'activity',
              label: 'Notifications',
              content: <LiveWorkflowPage view={personalView('Notifications')} role={role} onOpen={open} />,
            },
            {
              id: 'personal-activity',
              label: 'Activity',
              content: <LiveWorkflowPage view="Personal Activity" role={role} onOpen={open} />,
            },
            {
              id: 'engagement',
              label: 'Engagement',
              content: <LiveWorkflowPage view={personalView('Engagement Participation')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (role === 'HR' && active === 'Talent')
      return (
        <WorkspaceSectionTabs
          key={`talent-${hrSectionTarget ?? 'default'}`}
          label="Talent"
          className="hr-talent-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={['Recruitment', 'Onboarding', 'Performance', 'Learning', 'Engagement', 'Offboarding'].map((view) => ({
            id: routeForView(view),
            label: view,
            content: <LiveWorkflowPage view={view} role={role} onOpen={open} />,
          }))}
        />
      );
    if (role === 'HR' && active === 'Operations')
      return (
        <WorkspaceSectionTabs
          key={`operations-${hrSectionTarget ?? 'default'}`}
          label="Operations"
          className="hr-operations-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={[
            ['payroll', 'Payroll', 'Payroll & Compensation'],
            ['documents', 'Documents', 'Documents'],
            ['email', 'Email Delivery', 'HR Operations'],
            ['relations', 'Employee Relations', 'Employee Relations'],
            ['benefits', 'Benefits', 'Benefits'],
            ['assets', 'Assets & Expenses', 'Assets & Expenses'],
          ].map(([id, label, view]) => ({
            id,
            label,
            content: <LiveWorkflowPage view={view} role={role} onOpen={open} />,
          }))}
        />
      );
    if (role === 'HR' && active === 'Insights & Reports')
      return (
        <WorkspaceSectionTabs
          key={`insights-reports-${hrSectionTarget ?? 'default'}`}
          label="Insights and reports"
          initialTab={hrSectionTarget}
          tabs={[
            {
              id: 'insights',
              label: 'Insights',
              content: <LiveWorkflowPage view="Insights" role={role} onOpen={open} />,
            },
            { id: 'reports', label: 'Reports', content: <LiveWorkflowPage view="Reports" role={role} onOpen={open} /> },
          ]}
        />
      );
    if (role === 'HR' && active === 'Planning')
      return (
        <WorkspaceSectionTabs
          key={`planning-${decisionTarget?.view ?? 'default'}-${decisionTarget?.id ?? ''}-${
            decisionTarget?.view === 'Workforce Plans' ? (decisionTarget.scenarioId ?? '') : ''
          }`}
          label="Planning"
          className="hr-planning-tabs"
          initialTab={
            decisionTarget?.view === 'Scenarios'
              ? 'scenarios'
              : decisionTarget?.view === 'Workforce Plans'
                ? 'plans'
                : decisionTarget?.view === 'Recruitment Demand'
                  ? 'demand'
                  : undefined
          }
          tabs={[
            {
              id: 'scenarios',
              label: 'Scenario Planning',
              content: (
                <ScenarioPlanningPage
                  initialScenarioId={decisionTarget?.view === 'Scenarios' ? decisionTarget.id : undefined}
                  onCreatePlan={(scenarioId) => open('Workforce Plans', undefined, scenarioId)}
                />
              ),
            },
            {
              id: 'plans',
              label: 'Workforce Plans',
              content: (
                <WorkforcePlanningPage
                  canManagePlans
                  canCreateRecruitmentDemand
                  initialPlanId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.id : undefined}
                  initialScenarioId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.scenarioId : undefined}
                  onOpenDemand={(demandId) => open('Recruitment Demand', demandId)}
                />
              ),
            },
            {
              id: 'demand',
              label: 'Recruitment Demand',
              content: <RecruitmentDemandPage canCreateJobOpening />,
            },
          ]}
        />
      );
    if (role === 'HR' && active === 'Administration')
      return (
        <WorkspaceSectionTabs
          key={`administration-${hrSectionTarget ?? 'default'}`}
          label="Administration"
          className="hr-administration-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={[
            {
              id: 'organization',
              label: 'Organization Structure',
              content: <LiveWorkflowPage view="Organization Structure" role={role} onOpen={open} />,
            },
            {
              id: 'policies',
              label: 'Policies & Compliance',
              content: <LiveWorkflowPage view="Policies & Compliance" role={role} onOpen={open} />,
            },
            { id: 'access', label: 'Company Access', content: <CompanyAccessPage session={apiSession} /> },
            {
              id: 'audit',
              label: 'Audit Logs',
              content: <AuditLogsPage />,
            },
            {
              id: 'settings',
              label: 'Settings',
              content: <LiveWorkflowPage view="Settings" role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Recruitment Demand') return <RecruitmentDemandPage />;
    return null;
  }
  const consolidatedView = renderConsolidatedView();
  const primaryGroups = workspaceLens === 'personal' ? [{ label: 'My Workspace', items: personalPrimary }] : roleGroups;
  if (apiState === 'failed')
    return (
      <main className="workspace-connection-error">
        <section>
          <span>
            <ShieldAlert size={30} />
          </span>
          <p className="panel-kicker">Secure connection required</p>
          <h1>Your workspace could not be loaded</h1>
          <p>
            CitiSphere did not substitute local or sample records for your company data. Check the API connection and
            try again, or sign out safely.
          </p>
          <div>
            <button className="button" onClick={() => void refreshWorkspace()}>
              <RefreshCw size={17} /> Try again
            </button>
            <button className="ghost-button" onClick={() => void leaveWorkspace()}>
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  return (
    <main
      className="workspace-shell accessible-workspace role-workspace"
      style={{ '--tenant-color': tenantColor(branding.primaryColor) } as React.CSSProperties}
    >
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {isMobile && menu && (
        <button
          className="mobile-nav-backdrop"
          aria-label="Close navigation"
          onClick={() => {
            setMenu(false);
            menuButton.current?.focus();
          }}
        />
      )}
      <WorkspaceSidebar
        role={role}
        profile={profile}
        branding={branding}
        workspaceLens={workspaceLens}
        groups={primaryGroups}
        active={active}
        unreadCount={unreadCount}
        menuOpen={menu}
        isMobile={isMobile}
        navigationRef={navigation}
        icons={icons}
        onClose={() => {
          setMenu(false);
          menuButton.current?.focus();
        }}
        onOpen={open}
        onPersonalWorkspace={() => {
          setWorkspaceLens('personal');
          open('Home');
        }}
        onRoleWorkspace={() => {
          setWorkspaceLens('role');
          open(role === 'HR' ? 'HR Overview' : 'Executive Overview');
        }}
        onLeave={() => void leaveWorkspace()}
      />
      <section ref={mainScroll} className="workspace-main" inert={(isMobile && menu) || searchOpen ? true : undefined}>
        <header className={`workspace-header polished-header ${isOverview ? 'overview-header' : 'compact-header'}`}>
          <div className="header-primary">
            <button ref={menuButton} className="mobile-menu" aria-label="Open navigation" onClick={() => setMenu(true)}>
              <Menu size={22} />
            </button>
            <div className="workspace-heading">
              <p className="workspace-breadcrumb">
                {branding.name} <span>/</span> {role} <span>/</span> {active}
              </p>
              <h1>{isOverview ? profile.title : active}</h1>
              <p>
                {isOverview
                  ? profile.subtitle
                  : workspaceLens === 'personal'
                    ? 'Everything about your own workday, growth and employment.'
                    : scopeLabel}
              </p>
              <div className="workspace-context">
                <i className={apiConnected ? 'connected' : ''} />
                <b>{branding.name}</b>
                <span>{workspaceLens === 'personal' ? 'Personal records' : scopeLabel}</span>
                {unavailable.length > 0 ? (
                  <button type="button" className="cl-retry-chip" onClick={() => void loadSecondary(() => true)}>
                    {unavailable.join(', ')} unavailable. Retry
                  </button>
                ) : null}
              </div>
            </div>
            <div className="header-quick-actions">
              <button aria-label="Search workspace" title="Search (/)" onClick={() => setSearchOpen(true)}>
                <Search size={20} />
              </button>
              <button aria-label="Refresh workspace" title="Refresh" onClick={refreshWorkspace}>
                <RefreshCw size={18} />
              </button>
              <button
                className="notification-button"
                aria-label={unreadCount > 0 ? `Open notifications, ${unreadCount} unread` : 'Open notifications'}
                onClick={() => open('Requests & Activity')}
              >
                <Bell size={20} />
                {unreadCount > 0 && <i>{unreadCount}</i>}
              </button>
            </div>
          </div>
        </header>
        <div className="accessible-content role-content">
          {restrictedView ? (
            <section className="page-surface access-restricted">
              <span>
                <ShieldAlert size={28} />
              </span>
              <p className="panel-kicker">Role-based access</p>
              <h2>Access restricted</h2>
              <p>
                <b>{restrictedView}</b> is not available in this {role} workspace for {scopeLabel.toLowerCase()}.
              </p>
              <button className="button" onClick={() => open(defaultView)}>
                Return to my dashboard
              </button>
            </section>
          ) : isOverview && role === 'Employee' ? (
            !apiDashboard ? (
              workflowLoading()
            ) : (
              <PersonalSpace
                role={role}
                profile={profile}
                apiDashboard={apiDashboard}
                open={open}
                refresh={refreshWorkspace}
              />
            )
          ) : isOverview ? (
            apiDashboard && (role === 'HR' || role === 'Executive') ? (
              <RoleOverview
                role={role}
                dashboard={apiDashboard}
                scopeLabel={scopeLabel}
                onOpen={open}
                onOpenRecord={(view, id) => open(view, id)}
              />
            ) : (
              workflowLoading()
            )
          ) : active === 'Home' ? (
            apiDashboard ? (
              <PersonalSpace
                role={role}
                profile={profile}
                apiDashboard={apiDashboard}
                open={open}
                refresh={refreshWorkspace}
              />
            ) : (
              workflowLoading()
            )
          ) : consolidatedView ? (
            consolidatedView
          ) : active === 'Scenarios' || active === 'Scenario Planning' ? (
            <ScenarioPlanningPage
              initialScenarioId={decisionTarget?.view === 'Scenarios' ? decisionTarget.id : undefined}
              onCreatePlan={(scenarioId) => open('Workforce Plans', undefined, scenarioId)}
            />
          ) : active === 'Workforce Plans' || active === 'Workforce Planning' ? (
            <WorkforcePlanningPage
              canDecide
              canCreateRecruitmentDemand={apiSession.user.assignments.some(
                (assignment) => assignment.role === 'HR' && assignment.scope === 'ORGANIZATION',
              )}
              initialPlanId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.id : undefined}
              initialScenarioId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.scenarioId : undefined}
              onOpenDemand={(demandId) => open('Recruitment Demand', demandId)}
            />
          ) : active === 'Notifications' ? (
            <LiveWorkflowPage view={active} role={role} onOpen={open} />
          ) : active === 'Help center' ? (
            <SupportPage role={role} persona={initialPersona} />
          ) : liveViews.includes(active) ? (
            <LiveWorkflowPage
              view={
                workspaceLens === 'personal' && role !== 'Employee' && ['Attendance', 'Leave'].includes(active)
                  ? `My ${active}`
                  : active === 'Workforce Intelligence'
                    ? 'Workforce'
                    : active
              }
              role={role}
              onOpen={open}
            />
          ) : role === 'HR' && active === 'Company Access' ? (
            <CompanyAccessPage session={apiSession} />
          ) : (
            <section className="page-surface access-restricted">
              <ShieldAlert size={28} />
              <h2>Workspace unavailable</h2>
              <p>This destination is not connected to an authenticated workflow.</p>
              <button className="button" onClick={() => open(defaultView)}>
                Return to my dashboard
              </button>
            </section>
          )}
        </div>
      </section>
      {searchOpen && (
        <SearchDialog
          role={role}
          lens={workspaceLens}
          query={query}
          setQuery={setQuery}
          onClose={() => {
            setSearchOpen(false);
            setQuery('');
          }}
          onChoose={(item) => {
            setSearchOpen(false);
            setQuery('');
            open(item.target);
          }}
        />
      )}
    </main>
  );
}
