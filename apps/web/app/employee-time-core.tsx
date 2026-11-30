'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, Eye, Plane } from 'lucide-react';
import { ApiRequestError, apiGet, apiRequest } from './api';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FilterBar,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  SectionHeader,
  Select,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from './ui-foundation';

type Metrics = {
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number | null;
};
type Shift = { id: string; name: string; start: string; end: string; graceMinutes: number };
type Attendance = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status: string;
  metrics?: Metrics | null;
};

function shiftNote(metrics?: Metrics | null) {
  if (!metrics) return '—';
  const parts = [
    metrics.lateMinutes ? `${metrics.lateMinutes} min late` : '',
    metrics.earlyLeaveMinutes ? `${metrics.earlyLeaveMinutes} min early` : '',
    metrics.overtimeMinutes ? `${metrics.overtimeMinutes} min overtime` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'On time';
}
type Balance = {
  id: string;
  entitled: string;
  used: string;
  pending: string;
  year: number;
  policy: { id: string; code: string; name: string; annualDays: string; active: boolean };
};
type LeavePolicy = { id: string; code: string; name: string; annualDays: string; active: boolean };
type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string;
  status: string;
  createdAt: string;
  decidedAt?: string | null;
  decisionNote?: string | null;
  policy: { id?: string; code?: string; name: string; annualDays?: string };
};

function hoursBetween(entry: Attendance, end = Date.now()) {
  return Math.max(
    0,
    ((entry.checkOutAt ? new Date(entry.checkOutAt).getTime() : end) - new Date(entry.checkInAt).getTime()) / 3_600_000,
  );
}

function monthValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function sameMonth(value: string, month: string) {
  return value.slice(0, 7) === month;
}

function monthRange(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
}

async function attendanceRead<T>(path: string) {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status < 500) throw error;
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    return apiGet<T>(path);
  }
}

export function EmployeeAttendancePage() {
  const [today, setToday] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [month, setMonth] = useState(monthValue());
  const [status, setStatus] = useState('ALL');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [shift, setShift] = useState<Shift | null>(null);
  const [shareLocation, setShareLocation] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const range = monthRange(month);
      const [todayEntry, entries, myShift] = await Promise.all([
        attendanceRead<Attendance | null>('/attendance/today'),
        attendanceRead<Attendance[]>(`/attendance?from=${range.from}&to=${range.to}`),
        attendanceRead<Shift | null>('/attendance/my-shift').catch(() => null),
      ]);
      setShift(myShift && myShift.id ? myShift : null);
      setToday(todayEntry);
      setHistory(entries);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load attendance');
      setTone('error');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!today?.checkInAt || today.checkOutAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [today]);

  async function act(kind: 'check-in' | 'check-out') {
    setUpdating(true);
    try {
      let body: Record<string, number> = {};
      if (kind === 'check-in' && shareLocation) {
        // Only when the employee ticks the box; the browser asks for permission and the API stores ~100 m precision.
        const position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10_000 }),
        ).catch(() => null);
        if (position) body = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      }
      await apiRequest(`/attendance/${kind}`, { method: 'POST', body: JSON.stringify(body) });
      await load();
      setMessage(kind === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Attendance update failed');
      setTone('error');
    } finally {
      setUpdating(false);
    }
  }

  const monthRows = useMemo(() => history.filter((entry) => sameMonth(entry.workDate, month)), [history, month]);
  const visibleRows = status === 'ALL' ? monthRows : monthRows.filter((entry) => entry.status === status);
  const completed = monthRows.filter((entry) => entry.checkOutAt);
  const monthlyHours = completed.reduce((total, entry) => total + hoursBetween(entry), 0);
  const todayStatus = today?.checkOutAt ? 'COMPLETE' : today ? 'CHECKED_IN' : 'NOT_STARTED';

  if (loading) return <LoadingState title="Loading your attendance" />;
  if (loadFailed)
    return (
      <section className="page-surface">
        <ErrorState
          title="Attendance could not be loaded"
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  return (
    <section className="page-surface employee-attendance-page">
      <PageHeader
        eyebrow="Live workday"
        title="Attendance"
        description="Record your own workday and review stored attendance history."
        action={
          !today ? (
            <AppButton loading={updating} loadingLabel="Checking in…" onClick={() => void act('check-in')}>
              <Clock3 size={16} /> Check in
            </AppButton>
          ) : !today.checkOutAt ? (
            <AppButton loading={updating} loadingLabel="Checking out…" onClick={() => void act('check-out')}>
              <Clock3 size={16} /> Check out
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={message} tone={tone} />
      {shift && (
        <p className="attendance-shift-note">
          Your shift: <strong>{shift.name}</strong> {shift.start}–{shift.end}. Late is counted after a{' '}
          {shift.graceMinutes}
          -minute grace period.
        </p>
      )}
      {!today && (
        <label className="attendance-location-optin">
          <input type="checkbox" checked={shareLocation} onChange={(event) => setShareLocation(event.target.checked)} />
          Share my approximate location when I check in (optional, about 100 m precision, visible to HR)
        </label>
      )}
      <section className="attendance-today-card">
        <div>
          <small>Today’s status</small>
          <StatusBadge status={todayStatus} />
          <strong>{today ? `${hoursBetween(today, now).toFixed(1)} hours` : 'Ready to begin'}</strong>
        </div>
        <dl>
          <div>
            <dt>Check in</dt>
            <dd>
              {today?.checkInAt
                ? new Date(today.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt>Check out</dt>
            <dd>
              {today?.checkOutAt
                ? new Date(today.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt>Worked</dt>
            <dd>{today ? `${hoursBetween(today, now).toFixed(1)} hours` : '0.0 hours'}</dd>
          </div>
        </dl>
      </section>
      <div className="ui-stat-grid">
        <StatCard
          label="Recorded days"
          value={monthRows.length}
          note="Entries in selected month"
          icon={<CalendarDays size={18} />}
          tone="info"
        />
        <StatCard
          label="Completed days"
          value={completed.length}
          note="Check-in and check-out recorded"
          icon={<Clock3 size={18} />}
          tone="success"
        />
        <StatCard
          label="Recorded hours"
          value={monthlyHours.toFixed(1)}
          note="Completed entries only"
          icon={<Clock3 size={18} />}
          tone="neutral"
        />
      </div>
      <FilterBar>
        <FormField label="Month">
          <Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
        </FormField>
        <FormField label="Status">
          <Select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="ALL">All statuses</option>
            {[...new Set(monthRows.map((entry) => entry.status))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </Select>
        </FormField>
      </FilterBar>
      <div className="attendance-layout">
        <AttendanceCalendar month={month} entries={monthRows} />
        <section>
          <SectionHeader title="Attendance history" description="Times and duration from stored attendance entries." />
          <DataTable
            label="Attendance history"
            empty={
              !visibleRows.length ? (
                <EmptyState
                  title="No attendance records"
                  description="No entries match the selected month and status."
                  compact
                />
              ) : undefined
            }
          >
            {visibleRows.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Worked</th>
                    <th>Shift</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((entry) => (
                    <tr key={entry.id}>
                      <td>{new Date(entry.workDate).toLocaleDateString()}</td>
                      <td>
                        {new Date(entry.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td>
                        {entry.checkOutAt
                          ? new Date(entry.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Active'}
                      </td>
                      <td>{entry.checkOutAt ? `${hoursBetween(entry).toFixed(1)}h` : 'In progress'}</td>
                      <td>{shiftNote(entry.metrics)}</td>
                      <td>
                        <StatusBadge status={entry.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </DataTable>
        </section>
      </div>
    </section>
  );
}

function AttendanceCalendar({ month, entries }: { month: string; entries: Attendance[] }) {
  const [year, monthIndex] = month.split('-').map(Number);
  const days = new Date(year, monthIndex, 0).getDate();
  const offset = new Date(year, monthIndex - 1, 1).getDay();
  const byDay = new Map(entries.map((entry) => [new Date(entry.workDate).getDate(), entry]));
  return (
    <section className="attendance-calendar">
      <SectionHeader title="Monthly calendar" description="Recorded workdays for the selected month." />
      <div className="attendance-weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="attendance-calendar-grid">
        {Array.from({ length: offset }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const entry = byDay.get(day);
          return (
            <div key={day} className={entry ? 'has-entry' : ''}>
              <b>{day}</b>
              {entry ? (
                <>
                  <StatusBadge status={entry.status} />
                  <small className="attendance-calendar-mobile-status">
                    {entry.status === 'COMPLETED' ? 'Done' : entry.status.replaceAll('_', ' ')}
                  </small>
                </>
              ) : (
                <small>No record</small>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

type LeaveTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export function EmployeeLeavePage() {
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [tab, setTab] = useState<LeaveTab>('ALL');
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [balanceRows, requestRows, policyRows] = await Promise.all([
        apiGet<Balance[]>('/leave/balances'),
        apiGet<LeaveRequest[]>('/leave/requests?scope=mine'),
        apiGet<LeavePolicy[]>('/leave/policies'),
      ]);
      setBalances(balanceRows);
      setRequests(requestRows);
      setPolicies(policyRows.filter((policy) => policy.active));
      setSelected((current) => (current ? (requestRows.find((item) => item.id === current.id) ?? null) : null));
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load leave records');
      setTone('error');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending('create');
    try {
      await apiRequest('/leave/requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      await load();
      setMessage('Leave request submitted for review.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request leave');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  async function cancel(request: LeaveRequest) {
    setPending(request.id);
    try {
      await apiRequest(`/leave/requests/${request.id}/cancel`, { method: 'PATCH', body: '{}' });
      await load();
      setMessage('Leave request cancelled and the balance was restored.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to cancel request');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  if (loading) return <LoadingState title="Loading your leave records" />;
  if (loadFailed)
    return (
      <section className="page-surface">
        <ErrorState
          title="Leave could not be loaded"
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  const visible = tab === 'ALL' ? requests : requests.filter((request) => request.status === tab);
  const upcoming = requests.filter(
    (request) => request.status === 'APPROVED' && new Date(request.endDate) >= new Date(),
  );
  const canCancel = (request: LeaveRequest) =>
    request.status === 'PENDING' || (request.status === 'APPROVED' && new Date(request.startDate) > new Date());
  return (
    <section className="page-surface employee-leave-page">
      <PageHeader
        eyebrow="Time away"
        title="Leave"
        description="Review allowances, request time away and follow each decision."
      />
      <FeedbackSurface message={message} tone={tone} />
      {balances.some((balance) => Number(balance.pending) < 0) ? (
        <FeedbackSurface
          tone="error"
          message="A leave balance contains an invalid pending adjustment. The available figure is shown conservatively; People Operations should correct the source balance."
        />
      ) : null}
      <div className="ui-stat-grid leave-balance-cards">
        {balances.map((balance) => {
          const pendingDays = Number(balance.pending);
          const validPendingDays = Math.max(0, pendingDays);
          return (
            <StatCard
              key={balance.id}
              label={balance.policy.name}
              value={`${Math.max(0, Number(balance.entitled) - Number(balance.used) - validPendingDays)} days`}
              note={
                pendingDays < 0
                  ? `${balance.used} used · source balance needs review`
                  : `${balance.used} used${pendingDays ? ` · ${balance.pending} pending` : ''}`
              }
              icon={<Plane size={18} />}
              tone={pendingDays < 0 ? 'warning' : 'success'}
            />
          );
        })}
        {!balances.length && (
          <EmptyState
            title="No leave balances"
            description="People Operations has not assigned leave allowances yet."
            compact
          />
        )}
      </div>
      <section className="employee-leave-current">
        <SectionHeader
          title="Upcoming approved leave"
          description="Future approved requests from your stored leave history."
        />
        {upcoming.length ? (
          <div className="leave-upcoming-list">
            {upcoming.map((request) => (
              <button key={request.id} onClick={() => setSelected(request)}>
                <CalendarDays size={17} />
                <span>
                  <b>{request.policy.name}</b>
                  <small>
                    {new Date(request.startDate).toLocaleDateString()} –{' '}
                    {new Date(request.endDate).toLocaleDateString()}
                  </small>
                </span>
                <StatusBadge status={request.status} />
              </button>
            ))}
          </div>
        ) : (
          <EmptyState title="No upcoming leave" description="Approved future leave will appear here." compact />
        )}
        {policies.length > 0 && (
          <div className="leave-policy-summary">
            <b>Available policies</b>
            <p>{policies.map((policy) => `${policy.name} (${policy.annualDays} days annually)`).join(' · ')}</p>
          </div>
        )}
      </section>
      <SectionHeader
        title="Request history"
        description="Open a request to review dates, decision details or cancellation availability."
      />
      <Tabs
        label="Leave status"
        value={tab}
        onChange={setTab}
        tabs={(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as LeaveTab[]).map((value) => ({
          value,
          label: value[0] + value.slice(1).toLowerCase(),
          count: value === 'ALL' ? requests.length : requests.filter((item) => item.status === value).length,
        }))}
      />
      <DataTable
        label="Leave request history"
        empty={
          !visible.length ? (
            <EmptyState title="No matching requests" description="No leave requests match this status." compact />
          ) : undefined
        }
      >
        {visible.length ? (
          <table>
            <thead>
              <tr>
                <th>Leave type</th>
                <th>Dates</th>
                <th>Duration</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {visible.map((request) => (
                <tr key={request.id}>
                  <td>{request.policy.name}</td>
                  <td>
                    {new Date(request.startDate).toLocaleDateString()} –{' '}
                    {new Date(request.endDate).toLocaleDateString()}
                  </td>
                  <td>
                    {request.days} {Number(request.days) === 1 ? 'day' : 'days'}
                  </td>
                  <td>
                    <StatusBadge status={request.status} />
                  </td>
                  <td>
                    <AppButton
                      variant="icon"
                      aria-label={`View ${request.policy.name} leave request`}
                      onClick={() => setSelected(request)}
                    >
                      <Eye size={16} />
                    </AppButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </DataTable>
      <details className="ui-disclosure employee-leave-disclosure">
        <summary>
          <span>
            <Plane size={18} />
          </span>
          <span>
            <b>Apply for leave</b>
            <small>Open the form when you are ready to request time away.</small>
          </span>
        </summary>
        <form className="ui-form-grid employee-leave-form" onSubmit={submit}>
          <FormField label="Leave policy" required>
            <Select name="policyId" required defaultValue="">
              <option value="" disabled>
                Select leave type
              </option>
              {balances.map((balance) => (
                <option value={balance.policy.id} key={balance.id}>
                  {balance.policy.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="From" required>
            <Input name="startDate" type="date" required />
          </FormField>
          <FormField label="To" required>
            <Input name="endDate" type="date" required />
          </FormField>
          <FormField label="Reason" required className="wide-field">
            <Textarea name="reason" required maxLength={500} />
          </FormField>
          <AppButton disabled={!balances.length} loading={pending === 'create'} loadingLabel="Submitting…">
            Apply leave
          </AppButton>
        </form>
      </details>
      <Drawer
        open={Boolean(selected)}
        title="Leave request"
        description="Stored request and decision details."
        onClose={() => setSelected(null)}
        footer={
          selected && canCancel(selected) ? (
            <AppButton
              variant="danger"
              loading={pending === selected.id}
              loadingLabel="Cancelling…"
              onClick={() => void cancel(selected)}
            >
              Cancel request
            </AppButton>
          ) : undefined
        }
      >
        {selected && (
          <dl className="employee-detail-list">
            <div>
              <dt>Leave type</dt>
              <dd>{selected.policy.name}</dd>
            </div>
            <div>
              <dt>Dates</dt>
              <dd>
                {new Date(selected.startDate).toLocaleDateString()} – {new Date(selected.endDate).toLocaleDateString()}
              </dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>
                {selected.days} {Number(selected.days) === 1 ? 'day' : 'days'}
              </dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{selected.reason}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={selected.status} />
              </dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>{new Date(selected.createdAt).toLocaleString()}</dd>
            </div>
            {selected.decidedAt && (
              <div>
                <dt>Decision time</dt>
                <dd>{new Date(selected.decidedAt).toLocaleString()}</dd>
              </div>
            )}
            {selected.decisionNote && (
              <div>
                <dt>Decision note</dt>
                <dd>{selected.decisionNote}</dd>
              </div>
            )}
          </dl>
        )}
      </Drawer>
    </section>
  );
}
