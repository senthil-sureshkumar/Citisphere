'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Clock3, KeyRound, Laptop, RotateCcw, ShieldCheck, Smartphone } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PeopleRecordsPage } from './admin-workflows';
import { CompanySettingsPage } from './company-settings';
import { MyProfilePage } from './employee-profile';
import { OrganizationStructurePage } from './organization-structure';
import { TimeAdministrationPage } from './time-administration';
import { ConnectedRecruitmentPage, LifecycleOperationsPage } from './talent-lifecycle';
import { EmployeeAnalyticsPage } from './employee-analytics';
import { ActivityCenterPage } from './activity-center';
import { AttendancePage, LeavePage } from './employee-time';
import { EmployeeTalentPage } from './employee-talent';
import { TalentAdministrationPage } from './talent-administration';
import { DocumentsPage } from './documents-workflow';
import { HrDocumentsPage } from './hr-documents';
import { PayrollPage } from './payroll-workflow';
import { RequestsPage } from './employee-requests';
import { PoliciesPage } from './policies-workflow';
import { EngagementPage } from './engagement-workflow';
import { EngagementParticipationPage } from './engagement-participation';
import { BenefitsPage } from './benefits-workflow';
import { WorkforceIntelligencePage } from './workforce-intelligence';
import { EmailOperationsPage } from './email-operations';
import { AssetsExpensesPage } from './assets-expenses';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

import type { RoleName } from './workspace-role';
type WorkItem = {
  id: string;
  type: string;
  title: string;
  detail: string;
  status: string;
  priority: string;
  dueAt?: string | null;
  createdAt: string;
  route: string;
  action: string;
};

function MyWorkPage({ role, onOpen }: { role: RoleName; onOpen?: (route: string) => void }) {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('ALL');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiGet<{ items: WorkItem[] }>('/dashboard/work-items');
      setItems(result.items);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load your work queue');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const types = Array.from(new Set(items.map((item) => item.type)));
  const visible = filter === 'ALL' ? items : items.filter((item) => item.type === filter);
  const urgent = items.filter((item) => ['URGENT', 'HIGH'].includes(item.priority)).length;
  return (
    <section className="page-surface connected-page my-work-page">
      <Heading
        eyebrow="One accountable queue"
        title="My Work"
        copy={
          role === 'Employee'
            ? 'Follow your requests, assigned tasks and personal deadlines in one place.'
            : 'Review approvals, lifecycle tasks, employee requests and people decisions in priority order.'
        }
        action={
          <button className="notification-refresh" onClick={() => void load()}>
            <RotateCcw size={15} />
            Refresh
          </button>
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        <article>
          <span className="blue">
            <CheckCircle2 size={18} />
          </span>
          <small>Open work</small>
          <b>{items.length}</b>
          <em>Across connected workflows</em>
        </article>
        <article>
          <span className="orange">
            <Clock3 size={18} />
          </span>
          <small>Priority</small>
          <b>{urgent}</b>
          <em>High or overdue</em>
        </article>
        <article>
          <span className="green">
            <ShieldCheck size={18} />
          </span>
          <small>Scope</small>
          <b>{role}</b>
          <em>Permission-aware</em>
        </article>
      </div>
      <div className="work-queue-toolbar" aria-label="Work queue filters">
        <button className={filter === 'ALL' ? 'active' : ''} onClick={() => setFilter('ALL')}>
          All <span>{items.length}</span>
        </button>
        {types.map((type) => (
          <button key={type} className={filter === type ? 'active' : ''} onClick={() => setFilter(type)}>
            {type.toLowerCase().replaceAll('_', ' ')} <span>{items.filter((item) => item.type === type).length}</span>
          </button>
        ))}
      </div>
      {loading ? (
        <Loading />
      ) : (
        <div className="work-queue-list">
          {visible.map((item) => (
            <article key={item.id} className={`priority-${item.priority.toLowerCase()}`}>
              <span className="work-type">{item.type.slice(0, 2)}</span>
              <div>
                <div>
                  <b>{item.title}</b>
                  <em>{item.priority}</em>
                </div>
                <p>{item.detail}</p>
                <small>
                  {item.dueAt
                    ? `Due ${new Date(item.dueAt).toLocaleDateString()}`
                    : `Added ${new Date(item.createdAt).toLocaleDateString()}`}{' '}
                  · {item.status.replaceAll('_', ' ')}
                </small>
              </div>
              <button onClick={() => onOpen?.(item.route)}>
                {item.action}
                <ChevronRight size={15} />
              </button>
            </article>
          ))}
          {!visible.length && <Empty label="No work items in this view" />}
        </div>
      )}
    </section>
  );
}

type AccountSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  current: boolean;
};
function AccountSecurityPage() {
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, m] = await Promise.all([
        apiGet<AccountSession[]>('/auth/sessions'),
        apiGet<{ mfaEnabled: boolean }>('/auth/mfa'),
      ]);
      setSessions(s);
      setMfaEnabled(m.mfaEnabled);
      setFailed(false);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load account security');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (data.newPassword !== data.confirmPassword) {
      setFailed(true);
      setMessage('New passwords do not match.');
      return;
    }
    try {
      setFailed(false);
      const result = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword }),
      });
      setMessage(result.message);
      form.reset();
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to change password');
    }
  }
  async function revoke(id: string) {
    try {
      setFailed(false);
      await apiRequest(`/auth/sessions/${id}/revoke`, { method: 'POST', body: '{}' });
      setMessage('The selected device was signed out.');
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to revoke session');
    }
  }
  async function changeMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const currentPassword = String(new FormData(form).get('currentPassword') ?? '');
    try {
      setFailed(false);
      const result = await apiRequest<{ mfaEnabled: boolean }>('/auth/mfa', {
        method: 'POST',
        body: JSON.stringify({ enabled: !mfaEnabled, currentPassword }),
      });
      setMfaEnabled(result.mfaEnabled);
      setMessage(`Email verification ${result.mfaEnabled ? 'enabled' : 'disabled'}.`);
      form.reset();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to update email verification');
    }
  }
  function device(userAgent?: string | null) {
    const value = userAgent?.toLowerCase() ?? '';
    return value.includes('mobile')
      ? 'Mobile device'
      : value.includes('windows')
        ? 'Windows computer'
        : value.includes('mac')
          ? 'Mac computer'
          : 'Web browser';
  }
  return (
    <section className="page-surface connected-page security-page">
      <Heading
        eyebrow="Account protection"
        title="Security"
        copy="Protect your password, require an email verification code and review every signed-in device."
      />
      {message && (
        <div className={failed ? 'security-notice error' : 'security-notice'}>
          {failed ? null : <CheckCircle2 size={17} />}
          <span>{message}</span>
        </div>
      )}
      <div className="security-grid">
        <div className="security-stack">
          <form className="security-card" onSubmit={changePassword}>
            <header>
              <span>
                <KeyRound size={20} />
              </span>
              <div>
                <h3>Change password</h3>
                <p>Other devices are signed out automatically.</p>
              </div>
            </header>
            <label>
              Current password
              <input name="currentPassword" type="password" autoComplete="current-password" minLength={10} required />
            </label>
            <label>
              New password
              <input name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
            </label>
            <label>
              Confirm new password
              <input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required />
            </label>
            <small>Use at least 12 characters. Avoid names, company details and reused passwords.</small>
            <button className="button small">Update password securely</button>
          </form>
          <form className="security-card mfa-card" onSubmit={changeMfa}>
            <header>
              <span>
                <ShieldCheck size={20} />
              </span>
              <div>
                <h3>Email sign-in verification</h3>
                <p>Require a six-digit code after the password.</p>
              </div>
              <strong className={mfaEnabled ? 'healthy' : ''}>{mfaEnabled ? 'ON' : 'OFF'}</strong>
            </header>
            <p>Codes expire after ten minutes and are delivered through the company email service.</p>
            <label>
              Current password
              <input name="currentPassword" type="password" autoComplete="current-password" minLength={10} required />
            </label>
            <button className="button small">{mfaEnabled ? 'Disable verification' : 'Enable verification'}</button>
          </form>
        </div>
        <section className="security-card session-card">
          <header>
            <span>
              <Laptop size={20} />
            </span>
            <div>
              <h3>Signed-in devices</h3>
              <p>
                {sessions.length} active {sessions.length === 1 ? 'session' : 'sessions'}
              </p>
            </div>
          </header>
          {loading ? (
            <Loading />
          ) : (
            <div className="session-list">
              {sessions.map((item) => (
                <article key={item.id}>
                  <span>
                    {device(item.userAgent) === 'Mobile device' ? <Smartphone size={18} /> : <Laptop size={18} />}
                  </span>
                  <div>
                    <b>
                      {device(item.userAgent)} {item.current && <em>THIS DEVICE</em>}
                    </b>
                    <small>Last active {new Date(item.lastSeenAt).toLocaleString()}</small>
                    <small>
                      {item.ipAddress || 'Network address unavailable'} · expires{' '}
                      {new Date(item.expiresAt).toLocaleDateString()}
                    </small>
                  </div>
                  {!item.current && <button onClick={() => void revoke(item.id)}>Sign out</button>}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

export function LiveWorkflowPage({
  view,
  role,
  onOpen,
}: {
  view: string;
  role: RoleName;
  onOpen?: (route: string) => void;
}) {
  const personal = view.startsWith('My ');
  const normalized = personal ? view.slice(3) : view;
  if (view === 'My Work') return <MyWorkPage role={role} onOpen={onOpen} />;
  if (normalized === 'Notifications') return <ActivityCenterPage role={role} onOpen={onOpen} />;
  if (normalized === 'Profile')
    return <MyProfilePage onOpen={onOpen} documentsRoute={role === 'Employee' ? 'Documents' : 'My Documents'} />;
  if (normalized === 'Analytics') return <EmployeeAnalyticsPage onOpen={onOpen} useMyRoutes={role !== 'Employee'} />;
  if (normalized === 'Security') return <AccountSecurityPage />;
  if (normalized === 'Attendance') return <AttendancePage />;
  if (normalized === 'Attendance & Leave' && role !== 'Employee') return <TimeAdministrationPage role={role} />;
  if (normalized === 'Leave' || normalized === 'Attendance & Leave')
    return <LeavePage role={role} personal={personal} />;
  if (normalized === 'Documents') return role === 'HR' && !personal ? <HrDocumentsPage /> : <DocumentsPage />;
  if (normalized === 'Payroll & Compensation') return <PayrollPage role={role} />;
  if (normalized === 'Pay & Benefits' || normalized === 'Payroll')
    return (
      <>
        <PayrollPage role="Employee" />
        <BenefitsPage role={role} />
      </>
    );
  if (normalized === 'Benefits') return <BenefitsPage role={role} />;
  if (normalized === 'People') return <PeopleRecordsPage role={role} />;
  if (normalized === 'Organization Structure') return <OrganizationStructurePage role={role} />;
  if (normalized === 'Departments')
    return (
      <div className="department-composite">
        <OrganizationStructurePage role={role} mode="departments" />
        <PeopleRecordsPage role={role} />
      </div>
    );
  if (normalized === 'Settings') return <CompanySettingsPage role={role} />;
  if (normalized === 'Recruitment') return <ConnectedRecruitmentPage />;
  if (normalized === 'Onboarding') return <LifecycleOperationsPage initialType="ONBOARDING" />;
  if (normalized === 'Offboarding') return <LifecycleOperationsPage initialType="OFFBOARDING" />;
  if (role === 'HR' && !personal && (normalized === 'Performance' || normalized === 'Learning'))
    return <TalentAdministrationPage view={normalized} />;
  if (['Goals', 'Performance', 'Learning', 'Talent'].includes(normalized))
    return <EmployeeTalentPage view={normalized} />;
  if (normalized === 'HR Operations') return <EmailOperationsPage />;
  if (normalized === 'My Assets' || normalized === 'Assets') return <AssetsExpensesPage role={role} mode="Assets" />;
  if (normalized === 'My Expenses' || normalized === 'Expenses')
    return <AssetsExpensesPage role={role} mode="Expenses" />;
  if (normalized === 'Assets & Expenses') return <AssetsExpensesPage role={role} mode="Combined" />;
  if (['Requests', 'Employee Relations'].includes(normalized)) return <RequestsPage role={role} />;
  if (normalized === 'Engagement Participation') return <EngagementParticipationPage />;
  if (['Policies', 'Policies & Compliance'].includes(normalized)) return <PoliciesPage role={role} />;
  if (['Engagement', 'Experience'].includes(normalized)) return <EngagementPage role={role} />;
  if (
    [
      'Workforce',
      'Insights',
      'Workload',
      'Workforce Planning',
      'Reports',
      'Audit Logs',
      'Compensation',
      'Hiring',
      'Scenario Planning',
      'Risk & Forecasting',
      'Team',
    ].includes(normalized)
  )
    return <WorkforceIntelligencePage view={normalized} onOpen={onOpen} />;
  return null;
}
