'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  Gift,
  GraduationCap,
  HeartPulse,
  KeyRound,
  Laptop,
  Mail,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Target,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFileUrl, apiGet, apiRequest } from './api';
import { PearlDateInput, PearlDateTimeInput } from './pearl-controls';
import { CompanySettingsPage, MyProfilePage, OrganizationStructurePage, PeopleRecordsPage } from './admin-workflows';
import { TimeAdministrationPage } from './time-administration';
import { ConnectedRecruitmentPage, LifecycleOperationsPage } from './talent-lifecycle';

type RoleName = 'Employee' | 'HR' | 'Executive';
type Person = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  jobTitle: string;
  status: string;
  department: { id: string; name: string } | null;
  manager: { firstName: string; lastName: string } | null;
};
type Balance = { id: string; entitled: string; used: string; pending: string; policy: { id: string; name: string } };
type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string;
  status: string;
  employee: { firstName: string; lastName: string };
  policy: { name: string };
};
type Goal = {
  id: string;
  title: string;
  description: string;
  progress: number;
  status: string;
  targetDate: string;
  employee: { firstName: string; lastName: string };
};
type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  employee: { firstName: string; lastName: string };
};
type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: string;
  enrollments: Array<{ id: string; progress: number; status: string }>;
};
type Attendance = { id: string; workDate: string; checkInAt: string; checkOutAt?: string | null; status: string };
type DocumentRow = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
};
type PayrollLine = {
  id: string;
  basePay: string;
  allowances: string;
  deductions: string;
  hra: string;
  specialAllowance: string;
  bonus: string;
  lossOfPay: string;
  providentFund: string;
  esic: string;
  professionalTax: string;
  tds: string;
  netPay: string;
  employee?: { firstName: string; lastName: string };
};
type PayrollRun = {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  currency: string;
  status: string;
  items: PayrollLine[];
  _count?: { items: number };
};
type Payslip = PayrollLine & { status: string; run: PayrollRun };
type ServiceRequest = {
  id: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  resolutionNote?: string | null;
  createdAt: string;
  requester: { email: string; employee?: { firstName: string; lastName: string; jobTitle: string } | null };
  assignee?: { email: string; employee?: { firstName: string; lastName: string } | null } | null;
};
type Policy = {
  id: string;
  code: string;
  title: string;
  summary: string;
  content: string;
  version: number;
  status: string;
  requiresAcknowledgement: boolean;
  publishedAt?: string | null;
  acknowledgements: Array<{ acknowledgedAt: string }>;
  _count: { acknowledgements: number };
};
type Pulse = {
  id: string;
  title: string;
  question: string;
  status: string;
  minimumResponses: number;
  opensAt: string;
  closesAt: string;
  responded: boolean;
  _count: { responses: number };
};
type PulseAnalytics = {
  available: boolean;
  responseCount: number;
  minimumResponses: number;
  average?: number;
  distribution?: Array<{ score: number; count: number }>;
  message?: string;
};
type BenefitPlan = {
  id: string;
  code: string;
  name: string;
  description: string;
  provider: string;
  employeeContribution: string;
  employerContribution: string;
  active: boolean;
  enrollments: Array<{ id: string; status: string; employee: { id: string; firstName: string; lastName: string } }>;
  _count: { enrollments: number };
};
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
type EmailDeliverySummary = {
  counts: Record<string, number>;
  recent: Array<{
    id: string;
    recipient: string;
    subject: string;
    template: string;
    status: string;
    attempts: number;
    lastError?: string | null;
    sentAt?: string | null;
    nextAttemptAt: string;
    createdAt: string;
  }>;
};
type NotificationRow = {
  id: string;
  title: string;
  body: string;
  href?: string | null;
  status: string;
  readAt?: string | null;
  createdAt: string;
};
type AssetRow = {
  id: string;
  assetTag: string;
  name: string;
  category: string;
  serialNumber?: string | null;
  status: string;
  assignedAt?: string | null;
  returnedAt?: string | null;
  employee?: { id: string; firstName: string; lastName: string; employeeNumber: string } | null;
};
type ExpenseClaim = {
  id: string;
  category: string;
  amount: string;
  currency: string;
  incurredOn: string;
  description: string;
  status: string;
  decisionNote?: string | null;
  createdAt: string;
  employee: { id: string; firstName: string; lastName: string; employeeNumber: string };
};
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

function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected file'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

function Heading({
  eyebrow,
  title,
  copy,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="connected-heading">
      <div>
        <p className="panel-kicker">{eyebrow}</p>
        <h2>{title}</h2>
        <p>{copy}</p>
      </div>
      {action}
    </div>
  );
}
function Loading() {
  return (
    <div className="connected-empty">
      <span className="live-spinner" />
      <b>Loading live workspace</b>
      <span>Reading your permitted company records.</span>
    </div>
  );
}
function Empty({ label }: { label: string }) {
  return (
    <div className="connected-empty">
      <Search size={23} />
      <b>{label}</b>
      <span>New activity will appear here.</span>
    </div>
  );
}
function Notice({ text }: { text: string }) {
  return text ? (
    <div className="inline-success">
      <CheckCircle2 size={17} />
      {text}
    </div>
  ) : null;
}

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

function NotificationsPage({ role }: { role: RoleName }) {
  type NotificationFilter = 'ALL' | 'UNREAD' | 'ACTION' | 'PEOPLE' | 'SECURITY';
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('ALL');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiGet<NotificationRow[]>('/notifications'));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function read(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((item) => (item.id === id ? { ...item, status: 'READ', readAt: new Date().toISOString() } : item)),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update notification');
    }
  }
  async function readAll() {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((item) => ({ ...item, status: 'READ', readAt: item.readAt ?? new Date().toISOString() })),
      );
      setMessage('All notifications marked as read.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update notifications');
    }
  }
  function category(item: NotificationRow): Exclude<NotificationFilter, 'ALL' | 'UNREAD'> {
    const text = `${item.title} ${item.body}`.toLowerCase();
    if (/security|password|sign-in|device|access/.test(text)) return 'SECURITY';
    if (/employee|people|leave|review|candidate|onboard/.test(text)) return 'PEOPLE';
    return 'ACTION';
  }
  const unread = rows.filter((item) => item.status !== 'READ').length;
  const actions = rows.filter((item) => category(item) === 'ACTION').length;
  const security = rows.filter((item) => category(item) === 'SECURITY').length;
  const visible = rows.filter(
    (item) => filter === 'ALL' || (filter === 'UNREAD' && item.status !== 'READ') || category(item) === filter,
  );
  const roleCopy =
    role === 'Employee'
      ? 'Personal updates about your work, requests, pay and account.'
      : role === 'HR'
        ? 'People Operations approvals, delivery issues and employee lifecycle activity.'
        : 'Workforce decisions, department signals and governance updates inside your scope.';
  return (
    <section className="page-surface connected-page live-notifications">
      <Heading
        eyebrow={`${role} activity center`}
        title="Notifications"
        copy={roleCopy}
        action={
          <button className="button small" disabled={!unread} onClick={() => void readAll()}>
            <CheckCircle2 size={16} />
            Mark all as read
          </button>
        }
      />
      <Notice text={message} />
      <div className="notification-summary">
        <article>
          <span className="blue">
            <Bell size={18} />
          </span>
          <small>Unread</small>
          <b>{unread}</b>
          <em>Needs attention</em>
        </article>
        <article>
          <span className="orange">
            <Clock3 size={18} />
          </span>
          <small>Actions</small>
          <b>{actions}</b>
          <em>Workflow updates</em>
        </article>
        <article>
          <span className="green">
            <ShieldCheck size={18} />
          </span>
          <small>Security</small>
          <b>{security}</b>
          <em>Account activity</em>
        </article>
      </div>
      <div className="notification-toolbar">
        <div className="notification-filters" aria-label="Notification filters">
          {(['ALL', 'UNREAD', 'ACTION', 'PEOPLE', 'SECURITY'] as NotificationFilter[]).map((item) => (
            <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>
              {item[0] + item.slice(1).toLowerCase()}{' '}
              <span>
                {item === 'ALL'
                  ? rows.length
                  : item === 'UNREAD'
                    ? unread
                    : rows.filter((row) => category(row) === item).length}
              </span>
            </button>
          ))}
        </div>
        <button className="notification-refresh" onClick={() => void load()}>
          <RotateCcw size={15} />
          Refresh
        </button>
      </div>
      {loading ? (
        <Loading />
      ) : (
        <div className="notification-list detailed">
          {visible.map((item) => {
            const kind = category(item);
            return (
              <button
                key={item.id}
                className={item.status !== 'READ' ? 'unread' : ''}
                onClick={() => void read(item.id)}
              >
                <span className={kind === 'SECURITY' ? 'orange' : kind === 'PEOPLE' ? 'green' : 'blue'}>
                  {kind === 'SECURITY' ? (
                    <ShieldCheck size={18} />
                  ) : kind === 'PEOPLE' ? (
                    <MessageSquare size={18} />
                  ) : (
                    <Bell size={18} />
                  )}
                </span>
                <div>
                  <div className="notification-title">
                    <b>{item.title}</b>
                    <em>{kind.toLowerCase()}</em>
                  </div>
                  <p>{item.body}</p>
                  <small>
                    {new Date(item.createdAt).toLocaleString()} · {item.status === 'READ' ? 'Read' : 'Unread'}
                  </small>
                </div>
                {item.status !== 'READ' && <i aria-label="Unread" />}
                <ChevronRight size={17} />
              </button>
            );
          })}
          {!visible.length && (
            <Empty label={filter === 'UNREAD' ? 'You are all caught up' : `No ${filter.toLowerCase()} notifications`} />
          )}
        </div>
      )}
    </section>
  );
}

function LeavePage({ role, personal = false }: { role: RoleName; personal?: boolean }) {
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, r] = await Promise.all([
        apiGet<Balance[]>('/leave/balances'),
        apiGet<LeaveRequest[]>(personal ? '/leave/requests?scope=mine' : '/leave/requests'),
      ]);
      setBalances(b);
      setRequests(r);
    } finally {
      setLoading(false);
    }
  }, [personal]);
  useEffect(() => {
    void load();
  }, [load]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await apiRequest('/leave/requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      setMessage('Leave request submitted.');
      e.currentTarget.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request leave');
    }
  }
  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`/leave/requests/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, note: 'Reviewed in CitiSphere' }),
      });
      setMessage(`Request ${decision.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to decide request');
    }
  }
  async function cancel(id: string) {
    try {
      await apiRequest(`/leave/requests/${id}/cancel`, { method: 'PATCH', body: '{}' });
      setMessage('Leave request cancelled and balance restored.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to cancel request');
    }
  }
  const available = balances[0]
    ? Number(balances[0].entitled) - Number(balances[0].used) - Number(balances[0].pending)
    : 0;
  const selfService = personal || role === 'Employee';
  return (
    <section className="page-surface connected-page leave-center">
      <Heading
        eyebrow="Time away"
        title="Leave"
        copy={
          selfService
            ? 'Plan time away, check policy balances and follow every request from submission to decision.'
            : 'Review time-away requests with policy balance, dates and employee context. Attendance is managed separately.'
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        {[
          ['Available', String(available), 'Days'],
          ['Pending', String(requests.filter((r) => r.status === 'PENDING').length), 'Awaiting decision'],
          ['Approved', String(requests.filter((r) => r.status === 'APPROVED').length), 'Recorded'],
          ['Policies', String(balances.length), 'Available to you'],
        ].map(([l, v, n], i) => (
          <article key={l}>
            <span className={['green', 'orange', 'blue', 'green'][i]}>
              <CalendarDays size={18} />
            </span>
            <small>{l}</small>
            <b>{v}</b>
            <em>{n}</em>
          </article>
        ))}
      </div>
      <form className="live-form live-leave-form" onSubmit={submit}>
        <label>
          Leave policy
          <select name="policyId" required>
            {balances.map((b) => (
              <option value={b.policy.id} key={b.id}>
                {b.policy.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <PearlDateInput name="startDate" ariaLabel="Choose leave start date" required />
        </label>
        <label>
          To
          <PearlDateInput name="endDate" ariaLabel="Choose leave end date" required />
        </label>
        <label>
          Reason
          <input name="reason" required maxLength={500} />
        </label>
        <button className="button small">Submit request</button>
      </form>
      {loading ? (
        <Loading />
      ) : (
        <div className="live-request-list">
          {requests.map((r) => (
            <article key={r.id}>
              <span>
                {r.employee.firstName[0]}
                {r.employee.lastName[0]}
              </span>
              <div>
                <b>
                  {r.employee.firstName} {r.employee.lastName} · {r.policy.name}
                </b>
                <small>
                  {new Date(r.startDate).toLocaleDateString()} – {new Date(r.endDate).toLocaleDateString()} · {r.days}{' '}
                  days
                </small>
                <em>{r.reason}</em>
              </div>
              <strong className={r.status === 'APPROVED' ? 'healthy' : r.status === 'REJECTED' ? 'attention' : ''}>
                {r.status}
              </strong>
              {selfService && r.status === 'PENDING' && (
                <footer>
                  <button onClick={() => void cancel(r.id)}>Cancel request</button>
                </footer>
              )}
              {!selfService && r.status === 'PENDING' && (
                <footer>
                  <button onClick={() => void decide(r.id, 'REJECTED')}>Reject</button>
                  <button onClick={() => void decide(r.id, 'APPROVED')}>Approve</button>
                </footer>
              )}
            </article>
          ))}
          {!requests.length && <Empty label="No leave requests in your scope" />}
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

function AttendancePage() {
  const [today, setToday] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const [t, h] = await Promise.all([
      apiGet<Attendance | null>('/attendance/today'),
      apiGet<Attendance[]>('/attendance'),
    ]);
    setToday(t);
    setHistory(h);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function act(kind: 'check-in' | 'check-out') {
    try {
      await apiRequest(`/attendance/${kind}`, { method: 'POST', body: '{}' });
      setMessage(kind === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Attendance update failed');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live workday"
        title="Attendance"
        copy="Record today’s working time and review your production attendance history."
        action={
          !today ? (
            <button className="button small" onClick={() => void act('check-in')}>
              <Clock3 size={16} /> Check in
            </button>
          ) : !today.checkOutAt ? (
            <button className="button small" onClick={() => void act('check-out')}>
              <Clock3 size={16} /> Check out
            </button>
          ) : undefined
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        {[
          [
            'Today',
            today?.status ?? 'Not started',
            today?.checkInAt ? new Date(today.checkInAt).toLocaleTimeString() : 'Ready',
          ],
          ['Recent records', String(history.length), 'In scope'],
        ].map(([l, v, n], i) => (
          <article key={l}>
            <span className={i ? 'blue' : 'green'}>
              <Clock3 size={18} />
            </span>
            <small>{l}</small>
            <b>{v}</b>
            <em>{n}</em>
          </article>
        ))}
      </div>
      <div className="live-request-list">
        {history.map((h) => (
          <article key={h.id}>
            <span>
              <Clock3 size={17} />
            </span>
            <div>
              <b>{new Date(h.workDate).toLocaleDateString()}</b>
              <small>
                {new Date(h.checkInAt).toLocaleTimeString()}{' '}
                {h.checkOutAt ? `– ${new Date(h.checkOutAt).toLocaleTimeString()}` : '– Active'}
              </small>
            </div>
            <strong className="healthy">{h.status}</strong>
          </article>
        ))}
      </div>
    </section>
  );
}

function DocumentsPage() {
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(() => apiGet<DocumentRow[]>('/documents').then(setRows), []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size) {
      setMessage('Choose a file to upload.');
      return;
    }
    if (file.size > 25_000_000) {
      setMessage('Documents must be 25 MB or smaller.');
      return;
    }
    try {
      await apiRequest('/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: data.get('title'),
          category: data.get('category'),
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          contentBase64: await fileBase64(file),
        }),
      });
      setMessage('Document encrypted path and file content saved securely.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to upload document');
    }
  }
  async function remove(id: string) {
    try {
      await apiRequest(`/documents/${id}`, { method: 'DELETE' });
      setMessage('Document removed.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to remove document');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Secure employee files"
        title="Documents"
        copy="Upload and download real files through tenant-isolated, permission-aware storage."
      />
      <Notice text={message} />
      <form className="live-form live-document-form" onSubmit={create}>
        <label>
          Title
          <input name="title" required />
        </label>
        <label>
          Category
          <select name="category">
            <option>CONTRACT</option>
            <option>IDENTITY</option>
            <option>PAYROLL</option>
            <option>POLICY</option>
            <option>OTHER</option>
          </select>
        </label>
        <label>
          Document file
          <input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx" required />
        </label>
        <button className="button small">
          <FileText size={16} /> Upload securely
        </button>
      </form>
      <div className="document-grid">
        {rows.map((d) => (
          <article key={d.id}>
            <FileText size={19} />
            <div>
              <b>{d.title}</b>
              <small>
                {d.category} · {d.fileName} · {Math.max(1, Math.round(d.sizeBytes / 1024))} KB
              </small>
            </div>
            <div className="document-actions">
              <a aria-label={`Download ${d.title}`} href={apiFileUrl(`/documents/${d.id}/content`)}>
                <ChevronRight size={15} />
              </a>
              <button aria-label={`Delete ${d.title}`} onClick={() => void remove(d.id)}>
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
        {!rows.length && <Empty label="No documents in scope" />}
      </div>
    </section>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function PayrollPageLegacy({ role }: { role: RoleName }) {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    if (role === 'Employee') setPayslips(await apiGet<Payslip[]>('/payroll/me'));
    else {
      const [r, p] = await Promise.all([apiGet<PayrollRun[]>('/payroll/runs'), apiGet<Person[]>('/people')]);
      setRuns(r);
      setPeople(p);
    }
  }, [role]);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          payDate: data.payDate,
          currency: 'INR',
          items: [
            {
              employeeId: data.employeeId,
              basePay: Number(data.basePay),
              allowances: Number(data.allowances),
              deductions: Number(data.deductions),
            },
          ],
        }),
      });
      setMessage('Payroll run created in draft.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create payroll run');
    }
  }
  async function advance(run: PayrollRun) {
    const order = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
    const status = order[order.indexOf(run.status) + 1];
    if (!status) return;
    try {
      await apiRequest(`/payroll/runs/${run.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(`Payroll advanced to ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to advance payroll');
    }
  }
  if (role === 'Employee')
    return (
      <section className="page-surface connected-page">
        <Heading
          eyebrow="Private compensation"
          title="Pay & benefits"
          copy="Your approved payslips are visible only to you and authorized payroll operators."
        />
        <Notice text={message} />
        <div className="live-card-grid">
          {payslips.map((item) => (
            <article key={item.id}>
              <span>
                <FileText size={20} />
              </span>
              <small>
                {item.run.status} · pay date {new Date(item.run.payDate).toLocaleDateString()}
              </small>
              <h3>
                {item.run.currency} {Number(item.netPay).toLocaleString()}
              </h3>
              <p>
                Base {Number(item.basePay).toLocaleString()} + allowances {Number(item.allowances).toLocaleString()} −
                deductions {Number(item.deductions).toLocaleString()}
              </p>
              <b>
                {new Date(item.run.periodStart).toLocaleDateString()} –{' '}
                {new Date(item.run.periodEnd).toLocaleDateString()}
              </b>
            </article>
          ))}
        </div>
        {!payslips.length && <Empty label="No approved payslips yet" />}
      </section>
    );
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Controlled payroll"
        title="Payroll & compensation"
        copy="Prepare, validate, approve and pay each run through audited role-separated controls."
      />
      <Notice text={message} />
      {role === 'HR' && (
        <form className="live-form live-payroll-form" onSubmit={create}>
          <label>
            Employee
            <select name="employeeId" required defaultValue="">
              <option value="" disabled>
                Select employee
              </option>
              {people
                .filter((p) => p.status === 'ACTIVE')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Period start
            <PearlDateInput name="periodStart" ariaLabel="Choose payroll period start" required />
          </label>
          <label>
            Period end
            <PearlDateInput name="periodEnd" ariaLabel="Choose payroll period end" required />
          </label>
          <label>
            Pay date
            <PearlDateInput name="payDate" ariaLabel="Choose pay date" required />
          </label>
          <label>
            Base pay
            <input name="basePay" type="number" min="0" step="0.01" required />
          </label>
          <label>
            Allowances
            <input name="allowances" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Deductions
            <input name="deductions" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <button className="button small">Create payroll run</button>
        </form>
      )}
      <div className="live-card-grid">
        {runs.map((run) => {
          const total = run.items.reduce((sum, item) => sum + Number(item.netPay), 0);
          const next = {
            DRAFT: 'Validate',
            VALIDATING: 'Mark ready',
            READY: 'Executive approval',
            APPROVED: 'Mark paid',
          }[run.status];
          return (
            <article key={run.id}>
              <span>
                <FileText size={20} />
              </span>
              <small>
                {run.status} · {run._count?.items ?? run.items.length} employees
              </small>
              <h3>
                {run.currency} {total.toLocaleString()}
              </h3>
              <p>
                {new Date(run.periodStart).toLocaleDateString()} – {new Date(run.periodEnd).toLocaleDateString()}
              </p>
              <b>Pay date {new Date(run.payDate).toLocaleDateString()}</b>
              {next && (
                <button onClick={() => void advance(run)}>
                  {next}
                  <ChevronRight size={15} />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {!runs.length && <Empty label="No payroll runs yet" />}
    </section>
  );
}

function PayrollPage({ role }: { role: RoleName }) {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    if (role === 'Employee') setPayslips(await apiGet<Payslip[]>('/payroll/me'));
    else {
      const [r, p] = await Promise.all([apiGet<PayrollRun[]>('/payroll/runs'), apiGet<Person[]>('/people')]);
      setRuns(r);
      setPeople(p);
    }
  }, [role]);
  useEffect(() => {
    void load();
  }, [load]);
  function downloadPayslip(item: Payslip) {
    const rows = [
      ['CitiSphere payroll statement', ''],
      [
        'Pay period',
        `${new Date(item.run.periodStart).toLocaleDateString()} - ${new Date(item.run.periodEnd).toLocaleDateString()}`,
      ],
      ['Pay date', new Date(item.run.payDate).toLocaleDateString()],
      ['Currency', item.run.currency],
      ['Basic pay', item.basePay],
      ['House rent allowance', item.hra],
      ['Special allowance', item.specialAllowance],
      ['Bonus / incentive', item.bonus],
      ['Gross earnings', String(Number(item.basePay) + Number(item.allowances))],
      ['Loss of pay', item.lossOfPay],
      ['Provident fund', item.providentFund],
      ['ESIC', item.esic],
      ['Professional tax', item.professionalTax],
      ['TDS', item.tds],
      ['Total deductions', item.deductions],
      ['Net pay', item.netPay],
      ['Status', item.run.status],
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `CitiSphere-payslip-${item.run.periodEnd.slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const amount = (key: string) => Number(data[key] || 0);
    try {
      await apiRequest('/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          payDate: data.payDate,
          currency: 'INR',
          items: [
            {
              employeeId: data.employeeId,
              basePay: amount('basePay'),
              hra: amount('hra'),
              specialAllowance: amount('specialAllowance'),
              bonus: amount('bonus'),
              lossOfPay: amount('lossOfPay'),
              professionalTax: amount('professionalTax'),
              tds: amount('tds'),
            },
          ],
        }),
      });
      setMessage('Indian payroll preview created. PF and eligible ESIC were calculated by the server.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create payroll run');
    }
  }
  async function advance(run: PayrollRun) {
    const order = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
    const status = order[order.indexOf(run.status) + 1];
    if (!status) return;
    try {
      await apiRequest(`/payroll/runs/${run.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(`Payroll advanced to ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to advance payroll');
    }
  }
  if (role === 'Employee')
    return (
      <section className="page-surface connected-page india-payroll">
        <Heading
          eyebrow="Private compensation"
          title="Pay & benefits"
          copy="Review approved Indian payroll earnings, statutory deductions and net pay in one private statement."
        />
        <Notice text={message} />
        <div className="live-card-grid payroll-cards">
          {payslips.map((item) => {
            const gross = Number(item.basePay) + Number(item.allowances);
            return (
              <article key={item.id}>
                <span>
                  <FileText size={20} />
                </span>
                <small>
                  {item.run.status} · paid {new Date(item.run.payDate).toLocaleDateString()}
                </small>
                <h3>
                  {item.run.currency} {Number(item.netPay).toLocaleString('en-IN')}
                </h3>
                <div className="payroll-breakdown">
                  <b>
                    Gross <em>₹{gross.toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    Basic <em>₹{Number(item.basePay).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    HRA <em>₹{Number(item.hra).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    Other earnings{' '}
                    <em>₹{(Number(item.specialAllowance) + Number(item.bonus)).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    EPF + ESIC <em>₹{(Number(item.providentFund) + Number(item.esic)).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    PT + TDS <em>₹{(Number(item.professionalTax) + Number(item.tds)).toLocaleString('en-IN')}</em>
                  </b>
                </div>
                <p>
                  {new Date(item.run.periodStart).toLocaleDateString()} –{' '}
                  {new Date(item.run.periodEnd).toLocaleDateString()}
                </p>
                <button onClick={() => downloadPayslip(item)}>
                  <Download size={15} />
                  Download statement
                </button>
              </article>
            );
          })}
        </div>
        {!payslips.length && <Empty label="No approved payslips yet" />}
      </section>
    );
  return (
    <section className="page-surface connected-page india-payroll">
      <Heading
        eyebrow="India payroll workspace"
        title="Payroll & compensation"
        copy="Prepare itemized earnings, statutory estimates and role-separated approvals with an auditable run history."
      />
      <Notice text={message} />
      <div className="payroll-readiness">
        <article>
          <ShieldCheck size={18} />
          <div>
            <b>Statutory-aware preview</b>
            <span>EPF is estimated from eligible basic pay and ESIC from eligible gross pay.</span>
          </div>
        </article>
        <article>
          <CheckCircle2 size={18} />
          <div>
            <b>Four-step control</b>
            <span>HR prepares and validates; an Executive approves before payment.</span>
          </div>
        </article>
      </div>
      {role === 'HR' && (
        <form className="live-form india-payroll-form" onSubmit={create}>
          <label>
            Employee
            <select name="employeeId" required defaultValue="">
              <option value="" disabled>
                Select employee
              </option>
              {people
                .filter((person) => person.status === 'ACTIVE')
                .map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.firstName} {person.lastName} · {person.employeeNumber}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Period start
            <PearlDateInput name="periodStart" ariaLabel="Choose payroll period start" required />
          </label>
          <label>
            Period end
            <PearlDateInput name="periodEnd" ariaLabel="Choose payroll period end" required />
          </label>
          <label>
            Pay date
            <PearlDateInput name="payDate" ariaLabel="Choose pay date" required />
          </label>
          <label>
            Basic pay
            <input name="basePay" type="number" min="0" step="0.01" required />
          </label>
          <label>
            HRA
            <input name="hra" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Special allowance
            <input name="specialAllowance" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Bonus / incentive
            <input name="bonus" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Loss of pay
            <input name="lossOfPay" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Professional tax
            <input name="professionalTax" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Estimated TDS
            <input name="tds" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <button className="button small">Create payroll preview</button>
        </form>
      )}
      <div className="live-card-grid payroll-cards">
        {runs.map((run) => {
          const net = run.items.reduce((sum, item) => sum + Number(item.netPay), 0);
          const gross = run.items.reduce((sum, item) => sum + Number(item.basePay) + Number(item.allowances), 0);
          const deductions = run.items.reduce((sum, item) => sum + Number(item.deductions), 0);
          const next: Record<string, string> = {
            DRAFT: 'Validate',
            VALIDATING: 'Mark ready',
            READY: 'Executive approval',
            APPROVED: 'Mark paid',
          };
          return (
            <article key={run.id}>
              <span>
                <FileText size={20} />
              </span>
              <small>
                {run.status} · {run._count?.items ?? run.items.length} employees
              </small>
              <h3>₹{net.toLocaleString('en-IN')}</h3>
              <div className="payroll-breakdown">
                <b>
                  Gross <em>₹{gross.toLocaleString('en-IN')}</em>
                </b>
                <b>
                  Deductions <em>₹{deductions.toLocaleString('en-IN')}</em>
                </b>
                <b>
                  Net pay <em>₹{net.toLocaleString('en-IN')}</em>
                </b>
              </div>
              <p>
                {new Date(run.periodStart).toLocaleDateString()} – {new Date(run.periodEnd).toLocaleDateString()} · pay{' '}
                {new Date(run.payDate).toLocaleDateString()}
              </p>
              {next[run.status] && (
                <button onClick={() => void advance(run)}>
                  {next[run.status]}
                  <ChevronRight size={15} />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {!runs.length && <Empty label="No payroll runs yet" />}
    </section>
  );
}

function TalentPage({ view }: { view: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const [g, r, c] = await Promise.all([
      apiGet<Goal[]>('/talent/goals'),
      apiGet<Review[]>('/talent/reviews'),
      apiGet<Course[]>('/talent/courses'),
    ]);
    setGoals(g);
    setReviews(r);
    setCourses(c);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function progress(id: string, value: number) {
    try {
      await apiRequest(`/talent/goals/${id}`, { method: 'PATCH', body: JSON.stringify({ progress: value }) });
      setMessage('Goal progress updated.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update goal');
    }
  }
  async function enroll(courseId: string) {
    try {
      await apiRequest('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId }) });
      setMessage('Course enrollment created.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to enroll');
    }
  }
  const learning = view.includes('Learning');
  const performance = view.includes('Performance');
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live growth and performance"
        title={learning ? 'Learning' : performance ? 'Performance' : 'Goals'}
        copy="Goals, review cycles and learning records connected to the production employee profile."
      />
      <Notice text={message} />
      {learning ? (
        <div className="live-card-grid">
          {courses.map((c) => (
            <article key={c.id}>
              <span>
                <GraduationCap size={20} />
              </span>
              <small>
                {c.durationMinutes} minutes · {c.status}
              </small>
              <h3>{c.title}</h3>
              <p>{c.description}</p>
              <b>{c.enrollments[0]?.progress ?? 0}% complete</b>
              <button onClick={() => void enroll(c.id)}>
                Enroll <ChevronRight size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : performance ? (
        <div className="live-card-grid">
          {reviews.map((r) => (
            <article key={r.id}>
              <span>
                <Award size={20} />
              </span>
              <small>{r.status}</small>
              <h3>{r.cycleName}</h3>
              <p>
                {r.employee.firstName} {r.employee.lastName}
              </p>
              <b>Due {new Date(r.dueDate).toLocaleDateString()}</b>
            </article>
          ))}
        </div>
      ) : (
        <div className="live-card-grid">
          {goals.map((g) => (
            <article key={g.id}>
              <span>
                <Target size={20} />
              </span>
              <small>{g.status}</small>
              <h3>{g.title}</h3>
              <p>{g.description}</p>
              <div className="live-progress">
                <i style={{ width: `${g.progress}%` }} />
              </div>
              <b>
                {g.progress}% · {g.employee.firstName} {g.employee.lastName}
              </b>
              <button onClick={() => void progress(g.id, Math.min(100, g.progress + 10))}>
                Add 10% progress <ChevronRight size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function RequestsPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<ServiceRequest[]>([]);
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiGet<ServiceRequest[]>('/service-requests'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await apiRequest('/service-requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      setMessage('Your request was submitted to People Operations.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit request');
    }
  }
  async function update(item: ServiceRequest, status: string) {
    try {
      await apiRequest(`/service-requests/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote: notes[item.id] || item.resolutionNote || undefined }),
      });
      setMessage(`Request moved to ${status.toLowerCase().replaceAll('_', ' ')}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update request');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live People Operations desk"
        title={role === 'Employee' ? 'My requests' : 'Employee service requests'}
        copy="Submit, track and resolve employee questions with explicit ownership, status history and auditable outcomes."
      />
      <Notice text={message} />
      {role === 'Employee' && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Category
            <select name="category">
              <option>Employment letter</option>
              <option>Payroll question</option>
              <option>Benefits</option>
              <option>Profile correction</option>
              <option>Workplace support</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Priority
            <select name="priority">
              <option>NORMAL</option>
              <option>LOW</option>
              <option>HIGH</option>
              <option>URGENT</option>
            </select>
          </label>
          <label className="wide-field">
            Subject
            <input name="subject" required maxLength={180} />
          </label>
          <label className="wide-field">
            What do you need?
            <textarea name="description" required minLength={10} maxLength={4000} />
          </label>
          <button className="button small">
            <MessageSquare size={16} /> Submit request
          </button>
        </form>
      )}
      {loading ? (
        <Loading />
      ) : (
        <div className="request-workbench">
          {rows.map((item) => (
            <article key={item.id}>
              <header>
                <span>
                  <MessageSquare size={18} />
                </span>
                <div>
                  <small>
                    {item.category} · {item.priority}
                  </small>
                  <h3>{item.subject}</h3>
                  <p>{item.description}</p>
                </div>
                <strong
                  className={
                    item.status === 'RESOLVED' || item.status === 'CLOSED'
                      ? 'healthy'
                      : item.priority === 'URGENT'
                        ? 'attention'
                        : ''
                  }
                >
                  {item.status.replaceAll('_', ' ')}
                </strong>
              </header>
              <footer>
                <div>
                  <small>Requested by</small>
                  <b>
                    {item.requester.employee
                      ? `${item.requester.employee.firstName} ${item.requester.employee.lastName}`
                      : item.requester.email}
                  </b>
                  <time>{new Date(item.createdAt).toLocaleString()}</time>
                </div>
                {role === 'HR' ? (
                  <div className="request-resolution">
                    <input
                      aria-label={`Resolution note for ${item.subject}`}
                      value={notes[item.id] ?? item.resolutionNote ?? ''}
                      onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                      placeholder="Add progress or resolution note"
                    />
                    <select
                      aria-label={`Status for ${item.subject}`}
                      value={item.status}
                      onChange={(event) => void update(item, event.target.value)}
                    >
                      <option>OPEN</option>
                      <option>IN_PROGRESS</option>
                      <option>WAITING_ON_EMPLOYEE</option>
                      <option>RESOLVED</option>
                      <option>CLOSED</option>
                    </select>
                  </div>
                ) : item.status === 'RESOLVED' ? (
                  <button onClick={() => void update(item, 'CLOSED')}>Confirm and close</button>
                ) : (
                  <span>{item.resolutionNote || 'People Operations will update this request here.'}</span>
                )}
              </footer>
            </article>
          ))}
          {!rows.length && <Empty label="No service requests yet" />}
        </div>
      )}
    </section>
  );
}

function PoliciesPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<Policy[]>([]);
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => apiGet<Policy[]>('/policies').then(setRows), []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/policies', {
        method: 'POST',
        body: JSON.stringify({ ...data, requiresAcknowledgement: true }),
      });
      setMessage('Policy draft created with a new version number.');
      setCreating(false);
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create policy');
    }
  }
  async function action(id: string, kind: 'publish' | 'acknowledge') {
    try {
      await apiRequest(`/policies/${id}/${kind}`, { method: 'POST', body: '{}' });
      setMessage(kind === 'publish' ? 'Policy published and employees notified.' : 'Acknowledgement recorded.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update policy');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Governance and trust"
        title="Policies & compliance"
        copy="Publish controlled policy versions, notify employees and retain a verifiable acknowledgement record."
        action={
          role === 'HR' ? (
            <button className="button small" onClick={() => setCreating((value) => !value)}>
              <FileCheck2 size={16} />
              {creating ? 'Close editor' : 'Create policy version'}
            </button>
          ) : undefined
        }
      />
      <Notice text={message} />
      {creating && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Policy code
            <input name="code" placeholder="REMOTE_WORK" pattern="[A-Z0-9_-]{2,30}" required />
          </label>
          <label>
            Title
            <input name="title" required />
          </label>
          <label className="wide-field">
            Summary
            <input name="summary" required maxLength={500} />
          </label>
          <label className="wide-field">
            Policy content
            <textarea name="content" required minLength={30} maxLength={30000} />
          </label>
          <button className="button small">Save controlled draft</button>
        </form>
      )}
      <div className="policy-grid">
        {rows.map((policy) => {
          const acknowledged = policy.acknowledgements.length > 0;
          return (
            <article key={policy.id}>
              <header>
                <span>
                  <ShieldCheck size={19} />
                </span>
                <div>
                  <small>
                    {policy.code} · VERSION {policy.version}
                  </small>
                  <h3>{policy.title}</h3>
                </div>
                <strong className={policy.status === 'PUBLISHED' ? 'healthy' : ''}>{policy.status}</strong>
              </header>
              <p>{policy.summary}</p>
              <details>
                <summary>Read full policy</summary>
                <div className="policy-body">{policy.content}</div>
              </details>
              <footer>
                <span>
                  {policy._count.acknowledgements} acknowledgements
                  {policy.publishedAt ? ` · Published ${new Date(policy.publishedAt).toLocaleDateString()}` : ''}
                </span>
                {role === 'HR' && policy.status === 'DRAFT' ? (
                  <button onClick={() => void action(policy.id, 'publish')}>Publish and notify</button>
                ) : policy.status === 'PUBLISHED' && policy.requiresAcknowledgement && !acknowledged ? (
                  <button onClick={() => void action(policy.id, 'acknowledge')}>I have read and acknowledge</button>
                ) : acknowledged ? (
                  <b>
                    <CheckCircle2 size={15} /> Acknowledged
                  </b>
                ) : null}
              </footer>
            </article>
          );
        })}
        {!rows.length && <Empty label="No policies available" />}
      </div>
    </section>
  );
}

function EngagementPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<Pulse[]>([]);
  const [message, setMessage] = useState('');
  const [analytics, setAnalytics] = useState<Record<string, PulseAnalytics>>({});
  const load = useCallback(() => apiGet<Pulse[]>('/engagement/pulses').then(setRows), []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/engagement/pulses', {
        method: 'POST',
        body: JSON.stringify({ ...data, minimumResponses: Number(data.minimumResponses) }),
      });
      setMessage('Anonymous engagement pulse created as a draft.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create pulse');
    }
  }
  async function update(id: string, status: string) {
    try {
      await apiRequest(`/engagement/pulses/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(`Pulse moved to ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update pulse');
    }
  }
  async function respond(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest(`/engagement/pulses/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ ...data, score: Number(data.score) }),
      });
      setMessage('Your anonymous response was submitted.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit response');
    }
  }
  async function analyze(id: string) {
    try {
      const result = await apiGet<PulseAnalytics>(`/engagement/pulses/${id}/analytics`);
      setAnalytics((current) => ({ ...current, [id]: result }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load analytics');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Privacy-protected listening"
        title="Engagement"
        copy="Run focused pulse surveys while withholding analytics until the configured anonymity threshold is met."
      />
      <Notice text={message} />
      {role === 'HR' && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Pulse title
            <input name="title" required />
          </label>
          <label>
            Minimum responses
            <input name="minimumResponses" type="number" min="3" max="50" defaultValue="3" required />
          </label>
          <label className="wide-field">
            Question
            <input name="question" required maxLength={500} />
          </label>
          <label>
            Opens
            <PearlDateTimeInput name="opensAt" ariaLabel="Choose pulse opening date" defaultTime="09:00" required />
          </label>
          <label>
            Closes
            <PearlDateTimeInput name="closesAt" ariaLabel="Choose pulse closing date" defaultTime="17:00" required />
          </label>
          <button className="button small">
            <HeartPulse size={16} /> Create draft pulse
          </button>
        </form>
      )}
      <div className="pulse-grid">
        {rows.map((pulse) => (
          <article key={pulse.id}>
            <header>
              <span>
                <HeartPulse size={19} />
              </span>
              <div>
                <small>
                  {pulse.status} · {pulse._count.responses} RESPONSES
                </small>
                <h3>{pulse.title}</h3>
              </div>
              <strong>{new Date(pulse.closesAt).toLocaleDateString()}</strong>
            </header>
            <p>{pulse.question}</p>
            {pulse.status === 'OPEN' && !pulse.responded ? (
              <form onSubmit={(event) => void respond(event, pulse.id)}>
                <label>
                  How do you feel?
                  <div className="pulse-scale">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <label key={score}>
                        <input type="radio" name="score" value={score} required />
                        <span>{score}</span>
                      </label>
                    ))}
                  </div>
                </label>
                <label>
                  Optional anonymous comment
                  <textarea name="comment" maxLength={1000} />
                </label>
                <button>Submit anonymous response</button>
              </form>
            ) : pulse.responded ? (
              <div className="pulse-complete">
                <CheckCircle2 size={16} /> Response submitted anonymously
              </div>
            ) : null}
            <footer>
              {role === 'HR' && pulse.status === 'DRAFT' && (
                <button onClick={() => void update(pulse.id, 'OPEN')}>Open pulse</button>
              )}
              {role === 'HR' && pulse.status === 'OPEN' && (
                <button onClick={() => void update(pulse.id, 'CLOSED')}>Close pulse</button>
              )}
              {role !== 'Employee' && <button onClick={() => void analyze(pulse.id)}>View protected analytics</button>}
            </footer>
            {analytics[pulse.id] && (
              <div className="live-analytics">
                {analytics[pulse.id].available ? (
                  <>
                    <b>{analytics[pulse.id].average}/5 average</b>
                    <span>{analytics[pulse.id].responseCount} protected responses</span>
                    <div>
                      {analytics[pulse.id].distribution?.map((item) => (
                        <i
                          key={item.score}
                          style={{ height: `${Math.max(8, item.count * 18)}px` }}
                          title={`${item.score}: ${item.count}`}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    <b>Analytics protected</b>
                    <span>{analytics[pulse.id].message}</span>
                  </>
                )}
              </div>
            )}
          </article>
        ))}
        {!rows.length && <Empty label="No engagement pulses available" />}
      </div>
    </section>
  );
}

function BenefitsPage({ role }: { role: RoleName }) {
  const [plans, setPlans] = useState<BenefitPlan[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const planRows = await apiGet<BenefitPlan[]>('/benefits');
    setPlans(planRows);
    if (role === 'HR') setPeople(await apiGet<Person[]>('/people'));
  }, [role]);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/benefits', {
        method: 'POST',
        body: JSON.stringify({
          ...data,
          employeeContribution: Number(data.employeeContribution),
          employerContribution: Number(data.employerContribution),
        }),
      });
      setMessage('Benefit plan created and available for enrollment.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create benefit plan');
    }
  }
  async function enroll(event: React.FormEvent<HTMLFormElement>, planId: string) {
    event.preventDefault();
    const employeeId = String(new FormData(event.currentTarget).get('employeeId') ?? '');
    try {
      await apiRequest('/benefits/enrollments', {
        method: 'POST',
        body: JSON.stringify({ planId, ...(employeeId ? { employeeId } : {}) }),
      });
      setMessage('Benefit enrollment recorded.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to enroll');
    }
  }
  async function toggle(plan: BenefitPlan) {
    try {
      await apiRequest(`/benefits/${plan.id}`, { method: 'PATCH', body: JSON.stringify({ active: !plan.active }) });
      setMessage(`Benefit plan ${plan.active ? 'deactivated' : 'activated'}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update benefit plan');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Connected employee coverage"
        title="Benefits"
        copy="Manage real plan contributions and auditable employee enrollments within the company workspace."
      />
      <Notice text={message} />
      {role === 'HR' && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Plan code
            <input name="code" placeholder="HEALTH_PLUS" required />
          </label>
          <label>
            Plan name
            <input name="name" required />
          </label>
          <label>
            Provider
            <input name="provider" required />
          </label>
          <label>
            Employee contribution
            <input name="employeeContribution" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label>
            Employer contribution
            <input name="employerContribution" type="number" min="0" step="0.01" defaultValue="0" required />
          </label>
          <label className="wide-field">
            Description
            <textarea name="description" required minLength={10} />
          </label>
          <button className="button small">
            <Gift size={16} /> Create benefit plan
          </button>
        </form>
      )}
      <div className="live-card-grid">
        {plans.map((plan) => (
          <article key={plan.id}>
            <span>
              <Gift size={20} />
            </span>
            <small>
              {plan.code} · {plan.active ? 'ACTIVE' : 'INACTIVE'}
            </small>
            <h3>{plan.name}</h3>
            <p>{plan.description}</p>
            <b>
              {plan.provider} · Employee {Number(plan.employeeContribution).toLocaleString()} · Employer{' '}
              {Number(plan.employerContribution).toLocaleString()}
            </b>
            <em>{plan._count.enrollments} enrolled</em>
            {plan.active && (
              <form className="inline-enrollment" onSubmit={(event) => void enroll(event, plan.id)}>
                {role === 'HR' && (
                  <select name="employeeId" required defaultValue="">
                    <option value="" disabled>
                      Select employee
                    </option>
                    {people
                      .filter((person) => person.status === 'ACTIVE')
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.firstName} {person.lastName}
                        </option>
                      ))}
                  </select>
                )}
                <button>
                  {role === 'HR' ? 'Enroll employee' : 'Enroll in plan'}
                  <ChevronRight size={15} />
                </button>
              </form>
            )}
            {role === 'HR' && (
              <button onClick={() => void toggle(plan)}>{plan.active ? 'Deactivate' : 'Activate'} plan</button>
            )}
          </article>
        ))}
      </div>
      {!plans.length && <Empty label="No benefit plans available" />}
    </section>
  );
}

function InsightsPage({ view, role, onOpen }: { view: string; role: RoleName; onOpen?: (route: string) => void }) {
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
    const query = `from=${range.from}&to=${range.to}`;
    Promise.all([
      apiGet<InsightsSummary>(`/insights/workforce?${query}`),
      apiGet<WorkforceHistory['headcount']>(`/insights/history/headcount?${query}`),
      apiGet<WorkforceHistory['joinsExits']>(`/insights/history/joins-exits?${query}`),
      apiGet<WorkforceHistory['movements']>(`/insights/history/movements?${query}`),
      apiGet<ExplainableInsights>('/insights/explainable'),
    ])
      .then(([result, headcount, joinsExits, movements, explainableResult]) => {
        setData(result);
        setHistory({ headcount, joinsExits, movements });
        setExplainable(explainableResult);
        setMessage('');
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : 'Unable to load workforce insights'));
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
          title={view}
          copy="Loading live organization metrics within your assigned access scope."
        />
        <Notice text={message} />
        {!message && <Loading />}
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
  const planning = view === 'Scenario Planning' || view === 'Workforce Planning';
  const risk = view === 'Risk & Forecasting';
  const decisionRows = planning
    ? [
        ['Baseline plan', 'Current approved workforce and open demand', 'READY'],
        ['Growth case', `Model ${Math.max(1, data.metrics.openRoles)} approved roles and capability coverage`, 'DRAFT'],
        ['Efficiency case', 'Protect delivery while testing vacancy and mobility assumptions', 'REVIEW'],
      ]
    : [];
  const insightLabels: Record<ExplainableInsight['type'], string> = {
    HEADCOUNT_DECLINE: 'Headcount decline',
    INCREASING_EXITS: 'Increasing exits',
    HIGH_LEAVE_ACTIVITY: 'High leave activity',
    DECLINING_ENGAGEMENT: 'Declining engagement',
    LOW_REVIEW_COMPLETION: 'Low review completion',
    HIRING_GAP: 'Hiring pipeline gap',
  };
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow={`${presentation.eyebrow} · ${data.scope}`}
        title={view}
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
            <a className="button small" href={apiFileUrl(`/insights/report.csv?from=${range.from}&to=${range.to}`)}>
              <Download size={16} /> Export CSV
            </a>
          </div>
        }
      />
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
                    Rule: {insight.evidence.rule} Window: {insight.evidence.window.from} to{' '}
                    {insight.evidence.window.to}.
                  </small>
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
      {decisionRows.length > 0 && (
        <section className={`decision-register ${risk ? 'risk-register' : 'scenario-register'}`}>
          <header>
            <div>
              <p className="panel-kicker">{planning ? 'Decision workspace' : 'Prioritized register'}</p>
              <h3>{planning ? 'Compare workforce choices' : 'Risks requiring leadership attention'}</h3>
              <p>
                {role === 'HR'
                  ? 'People Operations can validate assumptions and ownership before executive review.'
                  : 'Signals are limited to your authorized organization or department scope.'}
              </p>
            </div>
            <span>
              <ShieldCheck size={17} />
              Governed data
            </span>
          </header>
          <div>
            {decisionRows.map(([title, copy, status], index) => (
              <article key={title}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <b>{title}</b>
                  <p>{copy}</p>
                </div>
                <strong className={status === 'ACTION' || status === 'WATCH' ? 'attention' : ''}>{status}</strong>
              </article>
            ))}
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

function EmailOperationsPage() {
  const [data, setData] = useState<EmailDeliverySummary | null>(null);
  const [message, setMessage] = useState('');
  const load = useCallback(() => apiGet<EmailDeliverySummary>('/email-delivery/summary').then(setData), []);
  useEffect(() => {
    void load();
  }, [load]);
  async function retry(id: string) {
    try {
      await apiRequest(`/email-delivery/${id}/retry`, { method: 'POST', body: '{}' });
      setMessage('Email safely requeued for delivery.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to retry delivery');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Production communication operations"
        title="Email delivery"
        copy="Monitor invitations, password resets, security codes and notices without exposing private message payloads."
      />
      <Notice text={message} />
      <div className="live-summary">
        {[
          ['Sent', data?.counts.SENT ?? 0, 'Delivered'],
          ['Pending', data?.counts.PENDING ?? 0, 'Queued'],
          ['Processing', data?.counts.PROCESSING ?? 0, 'In flight'],
          ['Failed', data?.counts.FAILED ?? 0, 'Needs review'],
        ].map(([label, value, note], index) => (
          <article key={String(label)}>
            <span className={['green', 'blue', 'orange', 'orange'][index]}>
              <Mail size={18} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      {!data ? (
        <Loading />
      ) : (
        <div className="email-delivery-list">
          {data.recent.map((item) => (
            <article key={item.id}>
              <span>
                <Mail size={18} />
              </span>
              <div>
                <b>{item.subject}</b>
                <small>
                  {item.recipient} · {item.template.replaceAll('_', ' ')}
                </small>
                <em>{item.lastError || `Queued ${new Date(item.createdAt).toLocaleString()}`}</em>
              </div>
              <strong className={item.status === 'SENT' ? 'healthy' : item.status === 'FAILED' ? 'attention' : ''}>
                {item.status}
              </strong>
              {item.status === 'FAILED' && (
                <button onClick={() => void retry(item.id)}>
                  <RotateCcw size={14} /> Retry
                </button>
              )}
            </article>
          ))}
          {!data.recent.length && <Empty label="No email delivery records yet" />}
        </div>
      )}
    </section>
  );
}

function AssetsExpensesPage({ role, mode }: { role: RoleName; mode: string }) {
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseClaim[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const showAssets = mode !== 'Expenses';
  const showExpenses = mode !== 'Assets';
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [assetRows, expenseRows, employeeRows] = await Promise.all([
        showAssets ? apiGet<AssetRow[]>('/hr-operations/assets') : Promise.resolve([]),
        showExpenses ? apiGet<ExpenseClaim[]>('/hr-operations/expenses') : Promise.resolve([]),
        role === 'HR' ? apiGet<Person[]>('/people') : Promise.resolve([]),
      ]);
      setAssets(assetRows);
      setExpenses(expenseRows);
      setPeople(employeeRows);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load assets and expenses');
    } finally {
      setLoading(false);
    }
  }, [role, showAssets, showExpenses]);
  useEffect(() => {
    void load();
  }, [load]);
  async function submitExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/hr-operations/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...data, amount: Number(data.amount) }),
      });
      setMessage('Expense claim submitted for review.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit expense claim');
    }
  }
  async function createAsset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await apiRequest('/hr-operations/assets', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      setMessage('Asset added to the company register.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create asset');
    }
  }
  async function assignAsset(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const employeeId = String(new FormData(event.currentTarget).get('employeeId') ?? '');
    try {
      await apiRequest(`/hr-operations/assets/${id}/assign`, { method: 'PATCH', body: JSON.stringify({ employeeId }) });
      setMessage('Asset assigned and recorded in the audit trail.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to assign asset');
    }
  }
  async function returnAsset(id: string) {
    try {
      await apiRequest(`/hr-operations/assets/${id}/return`, {
        method: 'PATCH',
        body: JSON.stringify({ note: 'Returned through People Operations' }),
      });
      setMessage('Asset returned to available inventory.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to return asset');
    }
  }
  async function decideExpense(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`/hr-operations/expenses/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          note:
            status === 'APPROVED'
              ? 'Receipts and policy checks completed.'
              : 'Claim requires correction or additional evidence.',
        }),
      });
      setMessage(`Expense ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to decide expense');
    }
  }
  async function payExpense(id: string) {
    try {
      await apiRequest(`/hr-operations/expenses/${id}/paid`, { method: 'PATCH', body: '{}' });
      setMessage('Expense marked as paid.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to mark expense paid');
    }
  }
  const assetAvailable = assets.filter((item) => item.status === 'AVAILABLE').length;
  const expensePending = expenses.filter((item) => item.status === 'SUBMITTED').length;
  const expenseApproved = expenses.filter((item) => item.status === 'APPROVED').length;
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow={role === 'HR' ? 'Company operations' : 'Employee self-service'}
        title={mode === 'Assets' ? 'My assets' : mode === 'Expenses' ? 'My expenses' : 'Assets & expenses'}
        copy={
          role === 'HR'
            ? 'Manage accountable equipment custody and reimbursements with company-isolated, auditable workflows.'
            : 'Review equipment assigned to you and submit expense claims without leaving your private workspace.'
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        {showAssets && (
          <article>
            <span className="blue">
              <Laptop size={18} />
            </span>
            <small>Assets in scope</small>
            <b>{assets.length}</b>
            <em>{assetAvailable} available</em>
          </article>
        )}
        {showAssets && (
          <article>
            <span className="green">
              <ShieldCheck size={18} />
            </span>
            <small>Assigned</small>
            <b>{assets.filter((item) => item.status === 'ASSIGNED').length}</b>
            <em>Custody recorded</em>
          </article>
        )}
        {showExpenses && (
          <article>
            <span className="orange">
              <FileCheck2 size={18} />
            </span>
            <small>Submitted claims</small>
            <b>{expensePending}</b>
            <em>Awaiting decision</em>
          </article>
        )}
        {showExpenses && (
          <article>
            <span className="green">
              <CheckCircle2 size={18} />
            </span>
            <small>Approved</small>
            <b>{expenseApproved}</b>
            <em>Awaiting payment</em>
          </article>
        )}
      </div>
      {showExpenses && (
        <form className="live-form live-form-grid" onSubmit={submitExpense}>
          <label>
            Category
            <select name="category" required>
              <option>Travel</option>
              <option>Meals</option>
              <option>Equipment</option>
              <option>Training</option>
              <option>Home office</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Amount
            <input name="amount" type="number" min="0.01" step="0.01" required />
          </label>
          <label>
            Currency
            <select name="currency" defaultValue="INR">
              <option>INR</option>
              <option>USD</option>
              <option>EUR</option>
              <option>GBP</option>
            </select>
          </label>
          <label>
            Expense date
            <PearlDateInput name="incurredOn" ariaLabel="Choose expense date" required />
          </label>
          <label className="wide-field">
            Business purpose
            <textarea name="description" minLength={10} maxLength={1000} required />
          </label>
          <button className="button small">
            <FileCheck2 size={16} />
            Submit expense
          </button>
        </form>
      )}
      {showAssets && role === 'HR' && (
        <form className="live-form live-form-grid" onSubmit={createAsset}>
          <label>
            Asset tag
            <input name="assetTag" placeholder="LAP-1042" required />
          </label>
          <label>
            Asset name
            <input name="name" placeholder="MacBook Pro 14" required />
          </label>
          <label>
            Category
            <select name="category">
              <option>Laptop</option>
              <option>Phone</option>
              <option>Monitor</option>
              <option>Access card</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Serial number
            <input name="serialNumber" placeholder="Optional" />
          </label>
          <button className="button small">
            <Laptop size={16} />
            Add asset
          </button>
        </form>
      )}
      {loading ? (
        <Loading />
      ) : (
        <>
          {showAssets && (
            <div className="live-card-grid">
              {assets.map((asset) => (
                <article key={asset.id}>
                  <span>
                    <Laptop size={20} />
                  </span>
                  <small>
                    {asset.assetTag} · {asset.status}
                  </small>
                  <h3>{asset.name}</h3>
                  <p>
                    {asset.category}
                    {asset.serialNumber ? ` · ${asset.serialNumber}` : ''}
                  </p>
                  <b>
                    {asset.employee
                      ? `Assigned to ${asset.employee.firstName} ${asset.employee.lastName}`
                      : 'Available inventory'}
                  </b>
                  {role === 'HR' && asset.status === 'AVAILABLE' && (
                    <form className="inline-enrollment" onSubmit={(event) => void assignAsset(event, asset.id)}>
                      <select name="employeeId" required defaultValue="">
                        <option value="" disabled>
                          Select employee
                        </option>
                        {people
                          .filter((person) => person.status === 'ACTIVE')
                          .map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.firstName} {person.lastName}
                            </option>
                          ))}
                      </select>
                      <button>
                        Assign
                        <ChevronRight size={15} />
                      </button>
                    </form>
                  )}
                  {role === 'HR' && asset.status === 'ASSIGNED' && (
                    <button onClick={() => void returnAsset(asset.id)}>
                      Record return
                      <RotateCcw size={15} />
                    </button>
                  )}
                </article>
              ))}
              {!assets.length && <Empty label="No assets in your scope" />}
            </div>
          )}
          {showExpenses && (
            <div className="live-request-list">
              {expenses.map((claim) => (
                <article key={claim.id}>
                  <span>
                    {claim.employee.firstName[0]}
                    {claim.employee.lastName[0]}
                  </span>
                  <div>
                    <b>
                      {claim.employee.firstName} {claim.employee.lastName} · {claim.category}
                    </b>
                    <small>
                      {new Date(claim.incurredOn).toLocaleDateString()} · {claim.currency}{' '}
                      {Number(claim.amount).toLocaleString()}
                    </small>
                    <em>
                      {claim.description}
                      {claim.decisionNote ? ` · ${claim.decisionNote}` : ''}
                    </em>
                  </div>
                  <strong
                    className={
                      claim.status === 'APPROVED' || claim.status === 'PAID'
                        ? 'healthy'
                        : claim.status === 'REJECTED'
                          ? 'attention'
                          : ''
                    }
                  >
                    {claim.status}
                  </strong>
                  {role === 'HR' && claim.status === 'SUBMITTED' && (
                    <footer>
                      <button onClick={() => void decideExpense(claim.id, 'REJECTED')}>Reject</button>
                      <button onClick={() => void decideExpense(claim.id, 'APPROVED')}>Approve</button>
                    </footer>
                  )}
                  {role === 'HR' && claim.status === 'APPROVED' && (
                    <footer>
                      <button onClick={() => void payExpense(claim.id)}>Mark paid</button>
                    </footer>
                  )}
                </article>
              ))}
              {!expenses.length && <Empty label="No expense claims in your scope" />}
            </div>
          )}
        </>
      )}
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
  if (normalized === 'Notifications') return <NotificationsPage role={role} />;
  if (normalized === 'Profile') return <MyProfilePage />;
  if (normalized === 'Security') return <AccountSecurityPage />;
  if (normalized === 'Attendance') return <AttendancePage />;
  if (normalized === 'Attendance & Leave' && role !== 'Employee') return <TimeAdministrationPage role={role} />;
  if (normalized === 'Leave' || normalized === 'Attendance & Leave')
    return <LeavePage role={role} personal={personal} />;
  if (normalized === 'Documents') return <DocumentsPage />;
  if (normalized === 'Payroll & Compensation') return <PayrollPage role={role} />;
  if (normalized === 'Pay & Benefits' || normalized === 'Payroll')
    return (
      <>
        <PayrollPage role="Employee" />
        <BenefitsPage role={role} />
      </>
    );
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
  if (['Goals', 'Performance', 'Learning', 'Talent'].includes(normalized)) return <TalentPage view={normalized} />;
  if (normalized === 'HR Operations') return <EmailOperationsPage />;
  if (normalized === 'My Assets' || normalized === 'Assets') return <AssetsExpensesPage role={role} mode="Assets" />;
  if (normalized === 'My Expenses' || normalized === 'Expenses')
    return <AssetsExpensesPage role={role} mode="Expenses" />;
  if (normalized === 'Assets & Expenses') return <AssetsExpensesPage role={role} mode="Combined" />;
  if (['Requests', 'Employee Relations'].includes(normalized)) return <RequestsPage role={role} />;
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
    return <InsightsPage view={normalized} role={role} onOpen={onOpen} />;
  return null;
}
