'use client';

import type { ApiSession, DashboardSummary, SessionUser } from '@citisphere/contracts';
import { Brand, Button } from '@citisphere/ui';
import {
  Bell, BriefcaseBusiness, CalendarCheck, CalendarDays, Check, ChevronRight, ClipboardList, FileText,
  GraduationCap, LayoutDashboard, LogOut, Menu, Search, ShieldCheck, Sparkles, Target, UserCircle,
  UserPlus, Users, Workflow, X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, api } from './api';

type View = 'dashboard' | 'profile' | 'people' | 'attendance' | 'leave' | 'documents' | 'lifecycle' | 'recruitment' | 'talent' | 'notifications' | 'security' | 'audit' | 'search';
type Person = { id: string; employeeNumber: string; firstName: string; lastName: string; workEmail: string; jobTitle: string; status: string; department: { id: string; name: string } | null; manager: { id: string; firstName: string; lastName: string } | null };
type Department = { id: string; code: string; name: string };
type Balance = { id: string; year: number; entitled: string; used: string; pending: string; policy: { id: string; name: string } };
type LeaveRequest = { id: string; startDate: string; endDate: string; days: string; reason: string; status: string; decisionNote?: string | null; employee: { id: string; firstName: string; lastName: string; jobTitle: string }; policy: { id: string; name: string } };
type Notification = { id: string; title: string; body: string; status: string; createdAt: string };
type AuditEntry = { id: string; action: string; resourceType: string; reason?: string | null; createdAt: string; actor?: { email: string; employee?: { firstName: string; lastName: string } | null } | null };
type Profile = Person & { joinedAt: string; manager: { id: string; firstName: string; lastName: string; workEmail: string } | null };
type Attendance = { id: string; workDate: string; checkInAt: string; checkOutAt?: string | null; status: string; note?: string | null };
type EmployeeDocument = { id: string; title: string; category: string; fileName: string; storageKey: string; contentType: string; sizeBytes: number; createdAt: string; employee: { id: string; firstName: string; lastName: string } };
type LifecycleTask = { id: string; title: string; description?: string | null; status: string; dueAt?: string | null; assignee?: { email: string; employee?: { firstName: string; lastName: string } | null } | null };
type LifecyclePlan = { id: string; type: string; status: string; targetDate: string; employee: { id: string; firstName: string; lastName: string; jobTitle: string }; tasks: LifecycleTask[] };
type JobOpening = { id: string; title: string; description: string; location: string; employmentType: string; status: string; department?: { id: string; name: string } | null; _count: { applications: number } };
type JobApplication = { id: string; stage: string; note?: string | null; appliedAt: string; candidate: { id: string; firstName: string; lastName: string; email: string; source: string }; jobOpening: { id: string; title: string } };
type LoginSession = { id: string; createdAt: string; lastSeenAt: string; expiresAt: string; ipAddress?: string | null; userAgent?: string | null; current: boolean };
type SearchResult = { id: string; type: 'PERSON' | 'DOCUMENT' | 'JOB'; title: string; detail: string; destination: View };
type Goal = { id: string; title: string; description: string; progress: number; status: string; targetDate: string; employee: { id: string; firstName: string; lastName: string; jobTitle: string } };
type Review = { id: string; cycleName: string; status: string; dueDate: string; selfSummary?: string | null; managerSummary?: string | null; rating?: number | null; employee: { id: string; firstName: string; lastName: string; jobTitle: string } };
type Course = { id: string; title: string; description: string; durationMinutes: number; status: string; enrollments: Array<{ id: string; status: string; progress: number }> };

function Login({ onLogin }: { onLogin: (user: SessionUser) => void }) {
  const [organizationSlug, setOrganizationSlug] = useState('northstar-labs');
  const [email, setEmail] = useState('maya@northstar.local');
  const [password, setPassword] = useState('CitiSphere2026!');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setMessage('');
    try {
      const result = await api<ApiSession>('/auth/login', { method: 'POST', body: JSON.stringify({ organizationSlug, email, password }) });
      onLogin(result.user);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to log in'); }
    finally { setLoading(false); }
  }
  return <main className="login-page">
    <section className="login-story">
      <Brand />
      <div><p className="eyebrow">Production foundation · Core HR</p><h1>People operations,<br/><span>clearly connected.</span></h1><p>CitiSphere connects employee records, permissions, workflows and workforce decisions in one calm workspace.</p></div>
      <div className="trust-row"><span><ShieldCheck size={17}/> Tenant isolated</span><span><Sparkles size={17}/> Explainable by design</span></div>
    </section>
    <section className="login-panel">
      <div className="secure-chip"><ShieldCheck size={19}/><span><b>Secure company access</b><small>Role and scope verified by the API</small></span></div>
      <p className="eyebrow">Welcome back</p><h2>Log in to CitiSphere</h2><p>Use the company code and work account assigned by your organization.</p>
      <form onSubmit={submit}>
        <label>Company code<input value={organizationSlug} onChange={(event) => setOrganizationSlug(event.target.value)} required/></label>
        <label>Work email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required/></label>
        <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required/></label>
        {message && <div className="error-message" role="alert">{message}</div>}
        <Button disabled={loading}>{loading ? 'Verifying access…' : 'Log in securely'} <ChevronRight size={18}/></Button>
      </form>
      <div className="dev-accounts"><b>Fictional local accounts</b><span>HR: maya@northstar.local</span><span>Manager: aaron@northstar.local</span><span>Employee: olivia@northstar.local</span><small>Password: CitiSphere2026!</small></div>
    </section>
  </main>;
}

function Dashboard({ data, onNavigate }: { data: DashboardSummary | null; onNavigate: (view: View) => void }) {
  if (!data) return <Loading label="Loading dashboard"/>;
  const metricIcons = [Users, CalendarDays, Workflow];
  return <>
    <header className="page-heading dashboard-hero"><div><p className="eyebrow">{data.role} WORKSPACE</p><h1>{data.greeting}</h1><p>Your priorities, people information and decisions are connected in one calm workspace.</p></div><div className="hero-actions"><span className="live-chip"><i/> Live workspace</span><Button onClick={() => onNavigate('profile')}>View my profile <ChevronRight size={17}/></Button></div></header>
    <section className="metric-grid">{data.metrics.map((metric, index) => { const Icon = metricIcons[index] ?? Sparkles; return <article key={metric.label}><span className={metric.tone}/><div className={`metric-icon ${metric.tone}`}><Icon size={20}/></div><small>{metric.label}</small><strong>{metric.value}</strong><p>{metric.detail}</p><button aria-label={`Open ${metric.label}`} onClick={() => onNavigate(index === 0 ? 'people' : index === 1 ? 'leave' : 'lifecycle')}><ChevronRight size={17}/></button></article>; })}</section>
    <section className="dashboard-lower"><section className="content-card priority-card"><div className="section-heading"><div><p className="eyebrow">NEEDS YOUR ATTENTION</p><h2>Priority actions <span>{data.actions.length}</span></h2><p>Real work waiting in your permission scope.</p></div></div><div className="action-list">{data.actions.map((action, index) => <button key={action.id} onClick={() => { const target = action.href.split('/').at(-1) as View; onNavigate(target === 'people' && action.id === 'profile' ? 'profile' : target); }}><i className={index === 0 ? 'orange' : index === 1 ? 'green' : 'blue'}>{index === 0 ? <ClipboardList size={20}/> : index === 1 ? <Users size={20}/> : <Workflow size={20}/>}</i><span><b>{action.title}</b><small>{action.detail}</small></span><ChevronRight size={18}/></button>)}</div></section><aside className="content-card foundation-card"><p className="eyebrow">CONNECTED FOUNDATION</p><h2>One source of truth</h2><p>Identity, records and decisions stay connected across every people workflow.</p><div><span><ShieldCheck size={18}/><b>Role-aware access</b><small>Server-verified permissions</small></span><span><Users size={18}/><b>Trusted people data</b><small>Tenant-isolated records</small></span><span><Workflow size={18}/><b>Auditable workflows</b><small>Every decision attributable</small></span></div></aside></section>
  </>;
}

function PeopleView({ user }: { user: SessionUser }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const isHr = user.roles.some((entry) => entry.role === 'HR');
  const load = useCallback(async () => {
    setLoading(true);
    try { const [peopleData, departmentsData] = await Promise.all([api<Person[]>('/people'), api<Department[]>('/people/departments')]); setPeople(peopleData); setDepartments(departmentsData); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const result = await api<{ activationToken?: string }>('/people', { method: 'POST', body: JSON.stringify(payload) });
      setMessage(result.activationToken ? `Employee invited. Development activation token: ${result.activationToken}` : 'Employee invited and activation email queued.');
      event.currentTarget.reset(); setCreating(false); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to invite employee'); }
  }
  return <>
    <header className="page-heading"><div><p className="eyebrow">PEOPLE FOUNDATION</p><h1>People directory</h1><p>One trusted record for every employee, role, team and reporting relationship.</p></div>{isHr && <Button onClick={() => setCreating((value) => !value)}>{creating ? <X size={17}/> : <UserPlus size={17}/>} {creating ? 'Close form' : 'Invite employee'}</Button>}</header>
    {creating && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">NEW EMPLOYEE</p><h2>Create and invite</h2><p>The employee activates their own password through a single-use link.</p></div></div><form className="employee-form" onSubmit={createEmployee}><label>Employee number<input name="employeeNumber" required/></label><label>First name<input name="firstName" required/></label><label>Last name<input name="lastName" required/></label><label>Work email<input name="workEmail" type="email" required/></label><label>Job title<input name="jobTitle" required/></label><label>Department<select name="departmentId" required defaultValue=""><option value="" disabled>Select department</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><input type="hidden" name="role" value="EMPLOYEE"/><input type="hidden" name="scope" value="SELF"/><Button>Save and create invitation <ChevronRight size={17}/></Button></form></section>}
    {message && <div className="status-message">{message}</div>}
    <section className="content-card table-card"><div className="section-heading"><div><p className="eyebrow">DIRECTORY</p><h2>{people.length} people in scope</h2></div><div className="search-box"><Search size={16}/> Permission-aware result</div></div>{loading ? <Loading label="Loading people"/> : <div className="people-table"><div className="table-head"><span>Employee</span><span>Role</span><span>Department</span><span>Status</span></div>{people.map((person) => <article key={person.id}><span className="person-cell"><i>{person.firstName[0]}{person.lastName[0]}</i><span><b>{person.firstName} {person.lastName}</b><small>{person.workEmail} · {person.employeeNumber}</small></span></span><span>{person.jobTitle}</span><span>{person.department?.name ?? 'Unassigned'}</span><span className="status-pill">{person.status}</span></article>)}</div>}</section>
  </>;
}

function LeaveView({ user }: { user: SessionUser }) {
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<{ id: string; value: 'APPROVED' | 'REJECTED'; note: string } | null>(null);
  const canReview = user.roles.some((entry) => entry.role === 'HR' || entry.role === 'EXECUTIVE');
  const load = useCallback(async () => { setLoading(true); try { const [b, r] = await Promise.all([api<Balance[]>('/leave/balances'), api<LeaveRequest[]>('/leave/requests')]); setBalances(b); setRequests(r); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const payload = Object.fromEntries(new FormData(event.currentTarget).entries()); try { await api('/leave/requests', { method: 'POST', body: JSON.stringify(payload) }); setMessage('Leave request submitted for approval.'); event.currentTarget.reset(); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to submit leave'); } }
  async function decide() { if (!decision) return; try { await api(`/leave/requests/${decision.id}/decision`, { method: 'PATCH', body: JSON.stringify({ decision: decision.value, note: decision.note }) }); setMessage(`Request ${decision.value.toLowerCase()}.`); setDecision(null); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to decide request'); } }
  const current = balances[0]; const available = current ? Number(current.entitled) - Number(current.used) - Number(current.pending) : 0;
  return <>
    <header className="page-heading"><div><p className="eyebrow">TIME AWAY</p><h1>Leave and availability</h1><p>Request, review and track time away with balance and audit updates.</p></div><span className="balance-chip"><b>{available}</b> days available</span></header>
    <section className="two-column"><section className="content-card"><div className="section-heading"><div><p className="eyebrow">REQUEST LEAVE</p><h2>Plan time away</h2></div></div><form className="leave-form" onSubmit={submit}><label>Leave policy<select name="policyId" required defaultValue={current?.policy.id ?? ''}>{balances.map((item) => <option key={item.id} value={item.policy.id}>{item.policy.name}</option>)}</select></label><div><label>From<input name="startDate" type="date" required/></label><label>To<input name="endDate" type="date" required/></label></div><label>Reason<textarea name="reason" rows={4} required maxLength={500}/></label><Button>Submit for approval <ChevronRight size={17}/></Button></form></section><section className="content-card"><div className="section-heading"><div><p className="eyebrow">BALANCE</p><h2>{current?.policy.name ?? 'Leave balance'}</h2></div></div><div className="balance-breakdown"><article><small>Entitled</small><b>{current?.entitled ?? '0'}</b></article><article><small>Used</small><b>{current?.used ?? '0'}</b></article><article><small>Pending</small><b>{current?.pending ?? '0'}</b></article><article className="highlight"><small>Available</small><b>{available}</b></article></div></section></section>
    {message && <div className="status-message">{message}</div>}
    {decision && <section className="content-card decision-panel"><div><p className="eyebrow">LEAVE DECISION</p><h2>{decision.value === 'APPROVED' ? 'Approve request' : 'Reject request'}</h2><p>Add a clear decision note so the employee understands the outcome.</p></div><textarea rows={3} value={decision.note} onChange={(event) => setDecision({ ...decision, note: event.target.value })} placeholder="Decision note (optional)" maxLength={500}/><span><Button onClick={() => void decide()}>{decision.value === 'APPROVED' ? <Check size={16}/> : <X size={16}/>} Confirm decision</Button><button className="quiet-button" onClick={() => setDecision(null)}>Cancel</button></span></section>}
    <section className="content-card"><div className="section-heading"><div><p className="eyebrow">REQUEST HISTORY</p><h2>{canReview ? 'Requests in your scope' : 'My requests'}</h2></div></div>{loading ? <Loading label="Loading leave requests"/> : <div className="request-list">{requests.length === 0 && <Empty label="No leave requests yet"/>}{requests.map((request) => <article key={request.id}><span className="date-tile"><b>{new Date(request.startDate).getUTCDate()}</b><small>{new Date(request.startDate).toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</small></span><span className="request-info"><b>{request.employee.firstName} {request.employee.lastName} · {request.policy.name}</b><small>{new Date(request.startDate).toLocaleDateString()} – {new Date(request.endDate).toLocaleDateString()} · {request.days} workdays</small><p>{request.reason}</p></span><span className={`request-status ${request.status.toLowerCase()}`}>{request.status}</span>{canReview && request.status === 'PENDING' && <span className="decision-actions"><button onClick={() => setDecision({ id: request.id, value: 'APPROVED', note: '' })}><Check size={16}/> Approve</button><button onClick={() => setDecision({ id: request.id, value: 'REJECTED', note: '' })}><X size={16}/> Reject</button></span>}</article>)}</div>}</section>
  </>;
}

function ProfileView() {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => { void api<Profile>('/profile/me').then(setProfile); }, []);
  if (!profile) return <Loading label="Loading profile"/>;
  return <><header className="page-heading"><div><p className="eyebrow">MY EMPLOYMENT RECORD</p><h1>{profile.firstName} {profile.lastName}</h1><p>Review the trusted employment information held by your organization.</p></div><span className="live-chip"><i/> {profile.status}</span></header><section className="content-card profile-grid"><article><small>Employee number</small><b>{profile.employeeNumber}</b></article><article><small>Work email</small><b>{profile.workEmail}</b></article><article><small>Job title</small><b>{profile.jobTitle}</b></article><article><small>Department</small><b>{profile.department?.name ?? 'Unassigned'}</b></article><article><small>Manager</small><b>{profile.manager ? `${profile.manager.firstName} ${profile.manager.lastName}` : 'Not assigned'}</b></article><article><small>Joined</small><b>{new Date(profile.joinedAt).toLocaleDateString()}</b></article></section></>;
}

function AttendanceView() {
  const [today, setToday] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => { const [current, entries] = await Promise.all([api<Attendance | null>('/attendance/today'), api<Attendance[]>('/attendance')]); setToday(current); setHistory(entries); }, []);
  useEffect(() => { void load(); }, [load]);
  async function action(kind: 'check-in' | 'check-out') { try { await api(`/attendance/${kind}`, { method: 'POST', body: '{}' }); setMessage(kind === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance update failed'); } }
  const worked = today?.checkOutAt ? Math.max(0, new Date(today.checkOutAt).getTime() - new Date(today.checkInAt).getTime()) / 3_600_000 : 0;
  return <><header className="page-heading"><div><p className="eyebrow">MY WORKDAY</p><h1>Attendance</h1><p>Record today’s working time and review your recent attendance.</p></div><span className="balance-chip"><b>{today?.status === 'CHECKED_IN' ? 'Live' : today ? `${worked.toFixed(1)}h` : '—'}</b> today</span></header>{message && <div className="status-message">{message}</div>}<section className="content-card attendance-today"><div><p className="eyebrow">TODAY</p><h2>{today ? (today.checkOutAt ? 'Workday completed' : 'You are checked in') : 'Ready to begin?'}</h2><p>{today ? `Started at ${new Date(today.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Start your workday when you are ready.'}</p></div>{!today ? <Button onClick={() => void action('check-in')}>Check in <ChevronRight size={17}/></Button> : !today.checkOutAt ? <Button onClick={() => void action('check-out')}>Check out <ChevronRight size={17}/></Button> : <span className="live-chip"><Check size={15}/> Complete</span>}</section><section className="content-card"><div className="section-heading"><div><p className="eyebrow">RECENT ATTENDANCE</p><h2>Last 31 records</h2></div></div><div className="simple-list">{history.length === 0 && <Empty label="No attendance records yet"/>}{history.map((entry) => <article key={entry.id}><span><b>{new Date(entry.workDate).toLocaleDateString()}</b><small>{entry.status.replaceAll('_', ' ')}</small></span><span>{new Date(entry.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {entry.checkOutAt ? new Date(entry.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'In progress'}</span></article>)}</div></section></>;
}

function DocumentsView({ user }: { user: SessionUser }) {
  const [items, setItems] = useState<EmployeeDocument[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(() => api<EmployeeDocument[]>('/documents').then(setItems), []);
  useEffect(() => { void load(); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); const payload = { ...Object.fromEntries(form.entries()), sizeBytes: Number(form.get('sizeBytes')) }; try { await api('/documents', { method: 'POST', body: JSON.stringify(payload) }); setMessage('Document record added securely.'); event.currentTarget.reset(); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to add document'); } }
  async function remove(id: string) { try { await api(`/documents/${id}`, { method: 'DELETE' }); setMessage('Document record removed.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to remove document'); } }
  return <><header className="page-heading"><div><p className="eyebrow">SECURE RECORDS</p><h1>Documents</h1><p>Permission-aware document metadata, ready for encrypted object storage.</p></div></header>{message && <div className="status-message">{message}</div>}<section className="two-column"><section className="content-card"><div className="section-heading"><div><p className="eyebrow">ADD DOCUMENT</p><h2>Register a secure file</h2></div></div><form className="leave-form" onSubmit={submit}><label>Title<input name="title" required/></label><label>Category<select name="category" defaultValue="OTHER"><option>CONTRACT</option><option>IDENTITY</option><option>PAYROLL</option><option>POLICY</option><option>OTHER</option></select></label><label>File name<input name="fileName" required/></label><label>Secure storage key<input name="storageKey" required placeholder="documents/employee/file.pdf"/></label><input type="hidden" name="contentType" value="application/pdf"/><label>Size in bytes<input name="sizeBytes" type="number" min="1" max="25000000" required/></label><Button>Add document record <ChevronRight size={17}/></Button></form></section><section className="content-card"><div className="section-heading"><div><p className="eyebrow">AVAILABLE DOCUMENTS</p><h2>{items.length} records</h2></div></div><div className="document-list">{items.length === 0 && <Empty label="No documents available"/>}{items.map((item) => <article key={item.id}><FileText size={20}/><span><b>{item.title}</b><small>{item.category} · {item.fileName} · {(item.sizeBytes / 1024).toFixed(1)} KB</small><small>{item.employee.firstName} {item.employee.lastName}</small></span><button aria-label={`Delete ${item.title}`} onClick={() => void remove(item.id)}><X size={16}/></button></article>)}</div></section></section></>;
}

function LifecycleView({ user }: { user: SessionUser }) {
  const [plans, setPlans] = useState<LifecyclePlan[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const isHr = user.roles.some((item) => item.role === 'HR');
  const load = useCallback(async () => { const [planData, peopleData] = await Promise.all([api<LifecyclePlan[]>('/lifecycle/plans'), api<Person[]>('/people')]); setPlans(planData); setPeople(peopleData); }, []);
  useEffect(() => { void load(); }, [load]);
  async function create(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { await api('/lifecycle/plans', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget).entries())) }); setMessage('Lifecycle plan created with accountable tasks.'); event.currentTarget.reset(); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to create plan'); } }
  async function update(id: string, status: string) { try { await api(`/lifecycle/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to update task'); } }
  return <><header className="page-heading"><div><p className="eyebrow">EMPLOYEE LIFECYCLE</p><h1>Onboarding and offboarding</h1><p>Coordinate each transition through owned, dated and auditable work.</p></div></header>{message && <div className="status-message">{message}</div>}{isHr && <section className="content-card"><div className="section-heading"><div><p className="eyebrow">NEW PLAN</p><h2>Start a lifecycle workflow</h2></div></div><form className="employee-form" onSubmit={create}><label>Employee<select name="employeeId" required defaultValue=""><option value="" disabled>Select employee</option>{people.map((person) => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}</select></label><label>Workflow<select name="type" defaultValue="ONBOARDING"><option>ONBOARDING</option><option>OFFBOARDING</option></select></label><label>Target date<input name="targetDate" type="date" required/></label><Button>Create workflow <ChevronRight size={17}/></Button></form></section>}<section className="plan-list">{plans.length === 0 && <section className="content-card"><Empty label="No lifecycle plans in scope"/></section>}{plans.map((plan) => <article className="content-card" key={plan.id}><div className="section-heading"><div><p className="eyebrow">{plan.type}</p><h2>{plan.employee.firstName} {plan.employee.lastName}</h2><p>{plan.employee.jobTitle} · Target {new Date(plan.targetDate).toLocaleDateString()}</p></div><span className={`request-status ${plan.status.toLowerCase()}`}>{plan.status.replaceAll('_', ' ')}</span></div><div className="task-list">{plan.tasks.map((task) => <article key={task.id}><button className={task.status === 'COMPLETE' ? 'task-check complete' : 'task-check'} onClick={() => void update(task.id, task.status === 'COMPLETE' ? 'TODO' : 'COMPLETE')} aria-label={`Mark ${task.title} ${task.status === 'COMPLETE' ? 'incomplete' : 'complete'}`}>{task.status === 'COMPLETE' && <Check size={15}/>}</button><span><b>{task.title}</b><small>{task.assignee?.employee ? `${task.assignee.employee.firstName} ${task.assignee.employee.lastName}` : task.assignee?.email ?? 'Unassigned'}{task.dueAt ? ` · due ${new Date(task.dueAt).toLocaleDateString()}` : ''}</small></span><select value={task.status} onChange={(event) => void update(task.id, event.target.value)}><option>TODO</option><option>IN_PROGRESS</option><option>BLOCKED</option><option>COMPLETE</option></select></article>)}</div></article>)}</section></>;
}

function RecruitmentView({ user }: { user: SessionUser }) {
  const [jobs, setJobs] = useState<JobOpening[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [message, setMessage] = useState('');
  const [panel, setPanel] = useState<'job' | 'candidate' | null>(null);
  const isHr = user.roles.some((item) => item.role === 'HR');
  const load = useCallback(async () => { const [jobData, applicationData, departmentData] = await Promise.all([api<JobOpening[]>('/recruitment/jobs'), api<JobApplication[]>('/recruitment/applications'), api<Department[]>('/people/departments')]); setJobs(jobData); setApplications(applicationData); setDepartments(departmentData); }, []);
  useEffect(() => { void load(); }, [load]);
  async function createJob(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { await api('/recruitment/jobs', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget).entries())) }); setMessage('Job opening created.'); event.currentTarget.reset(); setPanel(null); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to create job'); } }
  async function createApplication(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { await api('/recruitment/applications', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget).entries())) }); setMessage('Candidate added to the hiring pipeline.'); event.currentTarget.reset(); setPanel(null); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to add candidate'); } }
  async function move(id: string, stage: string) { try { await api(`/recruitment/applications/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) }); setMessage('Application stage updated.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to update stage'); } }
  const stages = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'];
  return <><header className="page-heading"><div><p className="eyebrow">TALENT ACQUISITION</p><h1>Recruitment</h1><p>Open roles, candidate records and hiring decisions on one accountable pipeline.</p></div>{isHr && <span className="header-actions"><Button onClick={() => setPanel(panel === 'job' ? null : 'job')}><BriefcaseBusiness size={17}/> New job</Button><button className="quiet-button" onClick={() => setPanel(panel === 'candidate' ? null : 'candidate')}><UserPlus size={17}/> Add candidate</button></span>}</header>{message && <div className="status-message">{message}</div>}{panel === 'job' && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">NEW OPENING</p><h2>Define the role</h2></div></div><form className="employee-form" onSubmit={createJob}><label>Job title<input name="title" required/></label><label>Department<select name="departmentId" defaultValue=""><option value="">Organization-wide</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Location<input name="location" required placeholder="Chennai · Hybrid"/></label><label>Employment type<select name="employmentType" defaultValue="FULL_TIME"><option>FULL_TIME</option><option>PART_TIME</option><option>CONTRACT</option><option>INTERNSHIP</option></select></label><label>Status<select name="status" defaultValue="OPEN"><option>DRAFT</option><option>OPEN</option><option>CLOSED</option></select></label><label className="span-two">Description<textarea name="description" rows={4} required maxLength={2000}/></label><Button>Create opening <ChevronRight size={17}/></Button></form></section>}{panel === 'candidate' && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">NEW APPLICATION</p><h2>Add a candidate</h2></div></div><form className="employee-form" onSubmit={createApplication}><label>Job opening<select name="jobOpeningId" required defaultValue=""><option value="" disabled>Select opening</option>{jobs.filter((job) => job.status !== 'CLOSED').map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label><label>Source<input name="source" required placeholder="Careers site, referral…"/></label><label>First name<input name="firstName" required/></label><label>Last name<input name="lastName" required/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone"/></label><label className="span-two">Recruiter note<textarea name="note" rows={3} maxLength={1000}/></label><Button>Add to pipeline <ChevronRight size={17}/></Button></form></section>}<section className="content-card"><div className="section-heading"><div><p className="eyebrow">OPENINGS</p><h2>{jobs.length} roles in scope</h2></div></div><div className="job-grid">{jobs.length === 0 && <Empty label="No job openings in scope"/>}{jobs.map((job) => <article key={job.id}><span className={`request-status ${job.status.toLowerCase()}`}>{job.status}</span><h3>{job.title}</h3><p>{job.department?.name ?? 'Organization'} · {job.location}</p><small>{job.employmentType.replaceAll('_', ' ')} · {job._count.applications} applications</small></article>)}</div></section><section className="content-card"><div className="section-heading"><div><p className="eyebrow">HIRING PIPELINE</p><h2>{applications.length} applications</h2></div></div><div className="pipeline">{stages.map((stage) => <section key={stage}><header><b>{stage}</b><span>{applications.filter((item) => item.stage === stage).length}</span></header>{applications.filter((item) => item.stage === stage).map((item) => <article key={item.id}><b>{item.candidate.firstName} {item.candidate.lastName}</b><small>{item.jobOpening.title}</small><small>{item.candidate.source}</small>{isHr && <select value={item.stage} onChange={(event) => void move(item.id, event.target.value)}>{stages.map((value) => <option key={value}>{value}</option>)}</select>}</article>)}</section>)}</div></section></>;
}

function SecurityView() {
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [message, setMessage] = useState('');
  const load = useCallback(() => api<LoginSession[]>('/auth/sessions').then(setSessions), []);
  useEffect(() => { void load(); }, [load]);
  async function revoke(id: string) { try { await api(`/auth/sessions/${id}/revoke`, { method: 'POST', body: '{}' }); setMessage('The selected session has been revoked.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to revoke session'); } }
  return <><header className="page-heading"><div><p className="eyebrow">ACCOUNT SECURITY</p><h1>Sessions and devices</h1><p>Review where your account is active and revoke access you no longer recognize.</p></div><span className="live-chip"><ShieldCheck size={15}/> Protected</span></header>{message && <div className="status-message">{message}</div>}<section className="content-card"><div className="section-heading"><div><p className="eyebrow">ACTIVE SESSIONS</p><h2>{sessions.length} authenticated devices</h2></div></div><div className="session-list">{sessions.map((session) => <article key={session.id}><ShieldCheck size={19}/><span><b>{session.current ? 'This device' : 'Authenticated device'}</b><small>{session.userAgent ?? 'Unknown browser'}</small><small>{session.ipAddress ?? 'IP unavailable'} · Last active {new Date(session.lastSeenAt).toLocaleString()}</small></span>{session.current ? <span className="request-status">CURRENT</span> : <button className="quiet-button" onClick={() => void revoke(session.id)}>Revoke</button>}</article>)}</div></section></>;
}

function SearchView({ query, onNavigate }: { query: string; onNavigate: (view: View) => void }) {
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { setLoading(true); void api<SearchResult[]>(`/search?q=${encodeURIComponent(query)}`).then(setItems).finally(() => setLoading(false)); }, [query]);
  return <><header className="page-heading"><div><p className="eyebrow">PERMISSION-AWARE SEARCH</p><h1>Results for “{query}”</h1><p>Only records within your company role and assigned scope are returned.</p></div></header><section className="content-card search-results">{loading ? <Loading label="Searching workspace"/> : items.length === 0 ? <Empty label="No matching records"/> : items.map((item) => <button key={`${item.type}-${item.id}`} onClick={() => onNavigate(item.destination)}><span>{item.type === 'PERSON' ? <Users size={19}/> : item.type === 'DOCUMENT' ? <FileText size={19}/> : <BriefcaseBusiness size={19}/>}</span><div><b>{item.title}</b><small>{item.type} · {item.detail}</small></div><ChevronRight size={18}/></button>)}</section></>;
}

function TalentView({ user }: { user: SessionUser }) {
  const [goals, setGoals] = useState<Goal[]>([]); const [reviews, setReviews] = useState<Review[]>([]); const [courses, setCourses] = useState<Course[]>([]); const [people, setPeople] = useState<Person[]>([]); const [message, setMessage] = useState(''); const [panel, setPanel] = useState<'goal' | 'review' | 'course' | null>(null);
  const isHr = user.roles.some((item) => item.role === 'HR');
  const load = useCallback(async () => { const [g, r, c, p] = await Promise.all([api<Goal[]>('/talent/goals'), api<Review[]>('/talent/reviews'), api<Course[]>('/talent/courses'), api<Person[]>('/people')]); setGoals(g); setReviews(r); setCourses(c); setPeople(p); }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(path: string, event: FormEvent<HTMLFormElement>, transform?: (data: Record<string, FormDataEntryValue>) => object) { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); try { await api(path, { method: 'POST', body: JSON.stringify(transform ? transform(values) : values) }); setMessage('Talent record saved.'); event.currentTarget.reset(); setPanel(null); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save record'); } }
  async function update(path: string, payload: object) { try { await api(path, { method: 'PATCH', body: JSON.stringify(payload) }); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to update record'); } }
  async function enroll(courseId: string) { try { await api('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId }) }); setMessage('Course added to your learning plan.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to enroll'); } }
  return <><header className="page-heading"><div><p className="eyebrow">PERFORMANCE AND GROWTH</p><h1>Talent development</h1><p>Goals, review cycles and learning progress connected to each employee.</p></div><span className="header-actions"><Button onClick={() => setPanel(panel === 'goal' ? null : 'goal')}><Target size={17}/> New goal</Button>{isHr && <><button className="quiet-button" onClick={() => setPanel(panel === 'review' ? null : 'review')}>Start review</button><button className="quiet-button" onClick={() => setPanel(panel === 'course' ? null : 'course')}>Create course</button></>}</span></header>{message && <div className="status-message">{message}</div>}{panel === 'goal' && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">NEW GOAL</p><h2>Set a measurable outcome</h2></div></div><form className="employee-form" onSubmit={(event) => void submit('/talent/goals', event)}>{isHr && <label>Employee<select name="employeeId" defaultValue=""><option value="">Myself</option>{people.map((person) => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}</select></label>}<label>Target date<input name="targetDate" type="date" required/></label><label className="span-two">Goal title<input name="title" required/></label><label className="span-two">Description<textarea name="description" rows={3} required/></label><Button>Create goal <ChevronRight size={17}/></Button></form></section>}{panel === 'review' && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">REVIEW CYCLE</p><h2>Schedule an employee review</h2></div></div><form className="employee-form" onSubmit={(event) => void submit('/talent/reviews', event)}><label>Employee<select name="employeeId" required defaultValue=""><option value="" disabled>Select employee</option>{people.map((person) => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}</select></label><label>Cycle name<input name="cycleName" required placeholder="2026 Mid-year review"/></label><label>Due date<input name="dueDate" type="date" required/></label><Button>Start review <ChevronRight size={17}/></Button></form></section>}{panel === 'course' && <section className="content-card create-panel"><div className="section-heading"><div><p className="eyebrow">LEARNING CATALOG</p><h2>Create a course</h2></div></div><form className="employee-form" onSubmit={(event) => void submit('/talent/courses', event, (value) => ({ ...value, durationMinutes: Number(value.durationMinutes) }))}><label>Course title<input name="title" required/></label><label>Duration (minutes)<input name="durationMinutes" type="number" min="5" required/></label><label>Status<select name="status" defaultValue="PUBLISHED"><option>DRAFT</option><option>PUBLISHED</option></select></label><label className="span-two">Description<textarea name="description" rows={3} required/></label><Button>Create course <ChevronRight size={17}/></Button></form></section>}<section className="content-card"><div className="section-heading"><div><p className="eyebrow">GOALS</p><h2>{goals.length} outcomes in scope</h2></div></div><div className="goal-grid">{goals.length === 0 && <Empty label="No goals yet"/>}{goals.map((goal) => <article key={goal.id}><span><b>{goal.title}</b><small>{goal.employee.firstName} {goal.employee.lastName} · due {new Date(goal.targetDate).toLocaleDateString()}</small></span><p>{goal.description}</p><div className="progress-track"><i style={{ width: `${goal.progress}%` }}/></div><footer><b>{goal.progress}%</b><input aria-label={`Progress for ${goal.title}`} type="range" min="0" max="100" step="10" value={goal.progress} onChange={(event) => void update(`/talent/goals/${goal.id}`, { progress: Number(event.target.value) })}/><span className={`request-status ${goal.status.toLowerCase()}`}>{goal.status}</span></footer></article>)}</div></section><section className="two-column"><section className="content-card"><div className="section-heading"><div><p className="eyebrow">REVIEWS</p><h2>Performance cycles</h2></div></div><div className="simple-list review-list">{reviews.length === 0 && <Empty label="No reviews in scope"/>}{reviews.map((review) => <article key={review.id}><span><b>{review.employee.firstName} {review.employee.lastName}</b><small>{review.cycleName} · due {new Date(review.dueDate).toLocaleDateString()}</small></span><select value={review.status} onChange={(event) => void update(`/talent/reviews/${review.id}`, { status: event.target.value })}><option>NOT_STARTED</option><option>SELF_REVIEW</option><option>MANAGER_REVIEW</option><option>COMPLETE</option></select></article>)}</div></section><section className="content-card"><div className="section-heading"><div><p className="eyebrow">LEARNING</p><h2>Course catalog</h2></div></div><div className="course-list">{courses.length === 0 && <Empty label="No published courses"/>}{courses.map((course) => { const enrollment = course.enrollments[0]; return <article key={course.id}><GraduationCap size={19}/><span><b>{course.title}</b><small>{course.durationMinutes} min · {course.description}</small></span>{!enrollment ? <button className="quiet-button" onClick={() => void enroll(course.id)}>Enroll</button> : <select value={enrollment.progress} onChange={(event) => void update(`/talent/enrollments/${enrollment.id}`, { progress: Number(event.target.value) })}><option value="0">0%</option><option value="25">25%</option><option value="50">50%</option><option value="75">75%</option><option value="100">Complete</option></select>}</article>; })}</div></section></section></>;
}

function NotificationsView() {
  const [items, setItems] = useState<Notification[]>([]);
  const load = useCallback(() => api<Notification[]>('/notifications').then(setItems), []);
  useEffect(() => { void load(); }, [load]);
  async function mark(id: string) { await api(`/notifications/${id}/read`, { method: 'PATCH' }); await load(); }
  return <><header className="page-heading"><div><p className="eyebrow">INBOX</p><h1>Notifications</h1><p>Workflow decisions and important people updates in one place.</p></div></header><section className="content-card notification-list">{items.length === 0 && <Empty label="You're all caught up"/>}{items.map((item) => <button key={item.id} className={item.status === 'UNREAD' ? 'unread' : ''} onClick={() => void mark(item.id)}><span><Bell size={18}/></span><div><b>{item.title}</b><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>{item.status === 'UNREAD' && <i/>}</button>)}</section></>;
}

function AuditView() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  useEffect(() => { void api<AuditEntry[]>('/audit').then(setItems); }, []);
  return <><header className="page-heading"><div><p className="eyebrow">TRUST AND TRACEABILITY</p><h1>Audit log</h1><p>Privileged and lifecycle actions remain attributable and reviewable.</p></div></header><section className="content-card audit-list">{items.map((item) => <article key={item.id}><span><ShieldCheck size={18}/></span><div><b>{item.action.replaceAll('_', ' ')}</b><small>{item.resourceType} · {item.actor?.employee ? `${item.actor.employee.firstName} ${item.actor.employee.lastName}` : item.actor?.email ?? 'System'}</small></div><time>{new Date(item.createdAt).toLocaleString()}</time></article>)}</section></>;
}

function Loading({ label }: { label: string }) { return <div className="loading"><i/><span>{label}…</span></div>; }
function Empty({ label }: { label: string }) { return <div className="empty"><ClipboardList size={25}/><b>{label}</b><span>New activity will appear here.</span></div>; }

function Workspace({ user, onLogout }: { user: SessionUser; onLogout: () => void }) {
  const [view, setView] = useState<View>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const isHr = user.roles.some((entry) => entry.role === 'HR');
  const isExecutive = user.roles.some((entry) => entry.role === 'EXECUTIVE');
  useEffect(() => { if (view === 'dashboard') void api<DashboardSummary>('/dashboard').then(setDashboard); }, [view]);
  const navigation = useMemo(() => [
    { id: 'dashboard' as const, label: 'Overview', icon: LayoutDashboard },
    { id: 'profile' as const, label: 'My profile', icon: UserCircle },
    { id: 'attendance' as const, label: 'Attendance', icon: CalendarCheck },
    { id: 'people' as const, label: 'People', icon: Users },
    { id: 'leave' as const, label: 'Leave', icon: CalendarDays },
    { id: 'documents' as const, label: 'Documents', icon: FileText },
    { id: 'lifecycle' as const, label: 'Lifecycle', icon: Workflow },
    { id: 'talent' as const, label: 'Talent', icon: Target },
    ...((isHr || isExecutive) ? [{ id: 'recruitment' as const, label: 'Recruitment', icon: BriefcaseBusiness }] : []),
    { id: 'notifications' as const, label: 'Notifications', icon: Bell },
    { id: 'security' as const, label: 'Security', icon: ShieldCheck },
    ...(isHr ? [{ id: 'audit' as const, label: 'Audit log', icon: ShieldCheck }] : []),
  ], [isHr, isExecutive]);
  async function logout() { await api('/auth/logout', { method: 'POST' }).catch(() => undefined); onLogout(); }
  const activeLabel = navigation.find((item) => item.id === view)?.label ?? 'Workspace';
  return <main className="workspace pearl-workspace"><aside className={mobileNav ? 'open' : ''}><div className="sidebar-head"><Brand/><button onClick={() => setMobileNav(false)}><X size={18}/></button></div><div className="account-card"><i>{user.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}</i><span><small>Signed in as</small><b>{user.displayName}</b><em>{user.roles.map((entry) => entry.role).join(' · ')}</em></span><ShieldCheck size={17}/></div><p className="nav-kicker">WORKSPACE</p><nav>{navigation.map(({ id, label, icon: Icon }) => <button key={id} className={view === id ? 'active' : ''} onClick={() => { setView(id); setMobileNav(false); }}><span><Icon size={18}/></span>{label}</button>)}</nav><button className="logout" onClick={() => void logout()}><LogOut size={18}/> Log out</button></aside><section className="workspace-main"><header className="topbar"><button className="menu-button" onClick={() => setMobileNav(true)}><Menu size={20}/></button><div className="topbar-heading"><small>Northstar Labs <span>/</span> {user.roles[0]?.role ?? 'Member'} <span>/</span> {activeLabel}</small><b>{activeLabel}</b></div><form className="top-search" onSubmit={(event) => { event.preventDefault(); const value = searchQuery.trim(); if (value.length >= 2) { setActiveQuery(value); setView('search'); } }}><Search size={17}/><input aria-label="Search workspace" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search people, jobs and documents"/></form><button className="topbar-action" aria-label="Open notifications" onClick={() => setView('notifications')}><Bell size={19}/></button></header><div className="page-content"><div className="scope-strip"><span><BriefcaseBusiness size={18}/></span><div><small>Signed-in access · Northstar Labs</small><b>{user.displayName} • {user.roles.map((entry) => entry.scope === 'SELF' ? 'Personal records only' : entry.scope === 'DEPARTMENT' ? 'Department scope' : 'Organization-wide access').join(' · ')}</b></div><Check size={18}/></div>{view === 'dashboard' && <Dashboard data={dashboard} onNavigate={setView}/>} {view === 'profile' && <ProfileView/>} {view === 'people' && <PeopleView user={user}/>} {view === 'attendance' && <AttendanceView/>} {view === 'leave' && <LeaveView user={user}/>} {view === 'documents' && <DocumentsView user={user}/>} {view === 'lifecycle' && <LifecycleView user={user}/>} {view === 'recruitment' && <RecruitmentView user={user}/>} {view === 'talent' && <TalentView user={user}/>} {view === 'notifications' && <NotificationsView/>} {view === 'security' && <SecurityView/>} {view === 'audit' && <AuditView/>} {view === 'search' && <SearchView query={activeQuery} onNavigate={setView}/>}</div></section></main>;
}

export default function Home() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => { api<ApiSession>('/auth/me').then((result) => setUser(result.user)).catch((error) => { if (!(error instanceof ApiError) || error.status !== 401) console.error(error); }).finally(() => setChecking(false)); }, []);
  if (checking) return <main className="boot-screen"><Brand/><Loading label="Opening CitiSphere"/></main>;
  return user ? <Workspace user={user} onLogout={() => setUser(null)}/> : <Login onLogin={setUser}/>;
}
