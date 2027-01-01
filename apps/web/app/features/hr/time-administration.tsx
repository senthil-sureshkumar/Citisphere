'use client';

import { formatDate } from '../shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock3, Plus, Save, Trash2, UsersRound } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import { PearlDateInput, PearlTimeSelect } from '../shared/pearl-controls';
import { useRevealWhenShown } from '../../ui/feedback';

import type { RoleName } from '../workspace/workspace-role';
type Policy = {
  id: string;
  code: string;
  name: string;
  annualDays: string;
  active: boolean;
  _count: { balances: number; requests: number };
};
type Shift = { id: string; name: string; start: string; end: string; graceMinutes: number; employeeCount: number };
type PersonOption = { id: string; firstName: string; lastName: string };
type Holiday = { id: string; name: string; holidayDate: string };
type RequestRow = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string;
  status: string;
  employee: { firstName: string; lastName: string; jobTitle: string };
  policy: { name: string };
};
type AttendanceRow = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status: string;
  metrics?: { lateMinutes: number; earlyLeaveMinutes: number; overtimeMinutes: number } | null;
  checkInLatitude?: string | null;
  checkInLongitude?: string | null;
  employee: {
    employeeNumber: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
    department: { name: string } | null;
    location: { name: string } | null;
  };
};

function Feedback({ message, error }: { message: string; error: boolean }) {
  const ref = useRevealWhenShown<HTMLDivElement>(message);
  return message ? (
    <div ref={ref} role={error ? 'alert' : 'status'} className={`time-feedback ${error ? 'error' : ''}`}>
      {!error && <CheckCircle2 size={17} />}
      <span>{message}</span>
    </div>
  ) : null;
}

function PearlDatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <PearlDateInput
      name="holidayDate"
      value={value}
      onValueChange={onChange}
      ariaLabel="Choose holiday date"
      required
    />
  );
}

export function TimeAdministrationPage({ role }: { role: RoleName }) {
  const canEdit = role === 'HR';
  const year = new Date().getFullYear();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [holidayDate, setHolidayDate] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, h, r, a] = await Promise.all([
        apiGet<Policy[]>('/leave/policies'),
        apiGet<Holiday[]>(`/leave/holidays?year=${year}`),
        apiGet<RequestRow[]>('/leave/requests'),
        apiGet<AttendanceRow[]>('/attendance/team'),
      ]);
      setPolicies(p);
      setHolidays(h);
      setRequests(r);
      setAttendance(a);
      if (canEdit) {
        const [sh, pe] = await Promise.all([apiGet<Shift[]>('/attendance/shifts'), apiGet<PersonOption[]>('/people')]);
        setShifts(sh);
        setPeople(pe);
      }
    } catch (value) {
      setError(true);
      setMessage(value instanceof Error ? value.message : 'Unable to load time administration');
    } finally {
      setLoading(false);
    }
  }, [year, canEdit]);
  useEffect(() => {
    void load();
  }, [load]);
  async function mutate(path: string, options: RequestInit, success: string) {
    try {
      setError(false);
      setMessage('');
      await apiRequest(path, options);
      setMessage(success);
      await load();
      return true;
    } catch (value) {
      setError(true);
      setMessage(value instanceof Error ? value.message : 'Unable to save change');
      return false;
    }
  }
  async function createShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const saved = await mutate(
      '/attendance/shifts',
      {
        method: 'POST',
        body: JSON.stringify({
          name: String(data.get('name') ?? ''),
          start: String(data.get('start') ?? ''),
          end: String(data.get('end') ?? ''),
          graceMinutes: Number(data.get('graceMinutes') ?? 10),
        }),
      },
      'Shift created.',
    );
    // A rejected save keeps what was typed so it can be corrected.
    if (saved) form.reset();
  }
  async function assignShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const shiftId = String(data.get('shiftId') ?? '');
    await mutate(
      '/attendance/shift-assignments',
      {
        method: 'PUT',
        body: JSON.stringify({ shiftId: shiftId || null, employeeIds: [String(data.get('employeeId') ?? '')] }),
      },
      shiftId ? 'Shift assigned.' : 'Shift removed from the employee.',
    );
  }
  async function createPolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    const saved = await mutate(
      '/leave/policies',
      { method: 'POST', body: JSON.stringify({ ...raw, annualDays: Number(raw.annualDays) }) },
      'Leave policy created and balances assigned.',
    );
    // A rejected save keeps what was typed so it can be corrected.
    if (saved) form.reset();
  }
  async function createHoliday(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!holidayDate) {
      setError(true);
      setMessage('Choose a holiday date before adding it.');
      return;
    }
    const form = event.currentTarget;
    const saved = await mutate(
      '/leave/holidays',
      { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) },
      'Company holiday added.',
    );
    // A rejected save keeps what was typed so it can be corrected.
    if (saved) {
      form.reset();
      setHolidayDate('');
    }
  }
  async function savePolicy(event: React.FormEvent<HTMLFormElement>, policy: Policy) {
    event.preventDefault();
    const raw = Object.fromEntries(new FormData(event.currentTarget));
    await mutate(
      `/leave/policies/${policy.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ name: raw.name, annualDays: Number(raw.annualDays), active: raw.active === 'true' }),
      },
      'Leave policy updated for the current leave year.',
    );
  }
  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    await mutate(
      `/leave/requests/${id}/decision`,
      { method: 'PATCH', body: JSON.stringify({ decision, note: 'Reviewed in time administration' }) },
      `Leave request ${decision.toLowerCase()}.`,
    );
  }
  const present = useMemo(
    () => new Set(attendance.map((item) => `${item.employee.employeeNumber}-${item.workDate.slice(0, 10)}`)).size,
    [attendance],
  );
  const pending = requests.filter((item) => item.status === 'PENDING').length;
  const completed = attendance.filter((item) => item.status === 'COMPLETED').length;
  return (
    <section className="page-surface time-admin">
      <header className="time-heading">
        <div>
          <p>LIVE TIME OPERATIONS</p>
          <h2>Attendance & Leave</h2>
          <span>
            Manage leave rules, company holidays, approvals and organization attendance from one governed workspace.
          </span>
        </div>
        <div>
          <span>
            <CalendarDays size={18} />
            {year} leave year
          </span>
          <span>
            <UsersRound size={18} />
            {role} scope
          </span>
        </div>
      </header>
      <Feedback message={message} error={error} />
      <div className="time-metrics">
        <article>
          <span>
            <Clock3 size={19} />
          </span>
          <small>Attendance records</small>
          <b>{present}</b>
          <em>Last 14 days</em>
        </article>
        <article>
          <span>
            <CalendarDays size={19} />
          </span>
          <small>Pending requests</small>
          <b>{pending}</b>
          <em className={pending ? 'is-pending' : undefined}>Need review</em>
        </article>
        <article>
          <span>
            <CheckCircle2 size={19} />
          </span>
          <small>Completed days</small>
          <b>{completed}</b>
          <em>Recorded</em>
        </article>
        <article>
          <span>
            <CalendarDays size={19} />
          </span>
          <small>Company holidays</small>
          <b>{holidays.length}</b>
          <em>{year}</em>
        </article>
      </div>
      {loading ? (
        <div className="time-loading">Loading time records…</div>
      ) : (
        <div className="time-layout">
          <main>
            <section className="time-card">
              <header>
                <div>
                  <p>APPROVAL QUEUE</p>
                  <h3>Leave requests</h3>
                </div>
                <strong>{pending} pending</strong>
              </header>
              <div className="approval-list">
                {requests.map((item) => (
                  <article key={item.id}>
                    <span>
                      {item.employee.firstName[0]}
                      {item.employee.lastName[0]}
                    </span>
                    <div>
                      <b>
                        {item.employee.firstName} {item.employee.lastName}
                      </b>
                      <small>
                        {item.policy.name} · {item.days} working {Number(item.days) === 1 ? 'day' : 'days'}
                      </small>
                      <em>
                        {formatDate(item.startDate)} – {formatDate(item.endDate)} · {item.reason}
                      </em>
                    </div>
                    <strong className={item.status.toLowerCase()}>{item.status}</strong>
                    {item.status === 'PENDING' && (
                      <footer>
                        <button onClick={() => void decide(item.id, 'REJECTED')}>Reject</button>
                        <button className="approve" onClick={() => void decide(item.id, 'APPROVED')}>
                          Approve
                        </button>
                      </footer>
                    )}
                  </article>
                ))}
                {!requests.length && <p className="time-empty">No leave requests are currently in scope.</p>}
              </div>
            </section>
            <section className="time-card">
              <header>
                <div>
                  <p>ATTENDANCE REGISTER</p>
                  <h3>Organization attendance</h3>
                </div>
                <strong>Past 14 days</strong>
              </header>
              <div className="attendance-table">
                <div className="table-head">
                  <span>Employee</span>
                  <span>Date</span>
                  <span>Check in</span>
                  <span>Check out</span>
                  <span>Status</span>
                </div>
                {attendance.map((item) => (
                  <article key={item.id}>
                    <div>
                      <b>
                        {item.employee.firstName} {item.employee.lastName}
                      </b>
                      <small>
                        {item.employee.department?.name ?? 'Unassigned'} ·{' '}
                        {item.employee.location?.name ?? 'No location'}
                      </small>
                    </div>
                    <span>{formatDate(item.workDate)}</span>
                    <span>
                      {new Date(item.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>
                      {item.checkOutAt
                        ? new Date(item.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Active'}
                    </span>
                    <strong>
                      {item.status.replace('_', ' ')}
                      {item.metrics?.lateMinutes ? ` · ${item.metrics.lateMinutes}m late` : ''}
                      {item.metrics?.overtimeMinutes ? ` · ${item.metrics.overtimeMinutes}m overtime` : ''}
                      {item.metrics?.earlyLeaveMinutes ? ` · left ${item.metrics.earlyLeaveMinutes}m early` : ''}
                      {item.checkInLatitude ? ' · location shared' : ''}
                    </strong>
                  </article>
                ))}
                {!attendance.length && <p className="time-empty">No attendance records in this period.</p>}
              </div>
            </section>
          </main>
          <aside>
            <section className="time-card">
              <header>
                <div>
                  <p>LEAVE CONFIGURATION</p>
                  <h3>Leave policies</h3>
                </div>
                <strong>{policies.filter((item) => item.active).length} active</strong>
              </header>
              {canEdit && (
                <form className="quick-create" onSubmit={createPolicy}>
                  <input name="code" required placeholder="CODE" pattern="[A-Za-z0-9_-]{2,20}" />
                  <input name="name" required placeholder="Policy name" />
                  <input name="annualDays" required type="number" min="0.5" max="365" step="0.5" placeholder="Days" />
                  <button aria-label="Add policy">
                    <Plus size={17} />
                  </button>
                </form>
              )}
              <div className="policy-editor">
                {policies.map((policy) => (
                  <form key={policy.id} onSubmit={(event) => void savePolicy(event, policy)}>
                    <div>
                      <small>
                        {policy.code} · {policy._count.balances} balances
                      </small>
                      <input name="name" defaultValue={policy.name} disabled={!canEdit} />
                    </div>
                    <label>
                      Days
                      <input
                        name="annualDays"
                        type="number"
                        min="0.5"
                        max="365"
                        step="0.5"
                        defaultValue={Number(policy.annualDays)}
                        disabled={!canEdit}
                      />
                    </label>
                    <label>
                      Status
                      <select name="active" defaultValue={String(policy.active)} disabled={!canEdit}>
                        <option value="true">Active</option>
                        <option value="false">Inactive</option>
                      </select>
                    </label>
                    {canEdit && (
                      <button aria-label={`Save ${policy.name}`}>
                        <Save size={16} />
                      </button>
                    )}
                  </form>
                ))}
              </div>
            </section>
            <section className="time-card">
              <header>
                <div>
                  <p>WORKING CALENDAR</p>
                  <h3>Company holidays</h3>
                </div>
                <strong>{year}</strong>
              </header>
              {canEdit && (
                <form className="quick-create holiday-create" onSubmit={createHoliday}>
                  <input name="name" required placeholder="Holiday name" />
                  <PearlDatePicker value={holidayDate} onChange={setHolidayDate} />
                  <button aria-label="Add holiday" disabled={!holidayDate}>
                    <Plus size={17} />
                  </button>
                </form>
              )}
              <div className="holiday-list">
                {holidays.map((item) => (
                  <article key={item.id}>
                    <span>
                      <b>{new Date(item.holidayDate).toLocaleDateString(undefined, { day: '2-digit' })}</b>
                      <small>{new Date(item.holidayDate).toLocaleDateString(undefined, { month: 'short' })}</small>
                    </span>
                    <div>
                      <b>{item.name}</b>
                      <small>
                        {new Date(item.holidayDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric' })}
                      </small>
                    </div>
                    {canEdit && (
                      <button
                        onClick={() =>
                          void mutate(`/leave/holidays/${item.id}`, { method: 'DELETE' }, 'Company holiday removed.')
                        }
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>
            {canEdit && (
              <section className="time-card">
                <header>
                  <div>
                    <p>WORKING HOURS</p>
                    <h3>Shifts</h3>
                  </div>
                  <strong>{shifts.length}</strong>
                </header>
                <form className="time-form" onSubmit={createShift}>
                  <input
                    name="name"
                    placeholder="Shift name, e.g. Day"
                    required
                    maxLength={60}
                    aria-label="Shift name"
                  />
                  <PearlTimeSelect name="start" required defaultValue="09:30" ariaLabel="Shift start" />
                  <PearlTimeSelect name="end" required defaultValue="18:00" ariaLabel="Shift end" />
                  <input
                    name="graceMinutes"
                    type="number"
                    min={0}
                    max={120}
                    defaultValue={10}
                    aria-label="Grace minutes"
                  />
                  <button type="submit">
                    <Plus size={16} /> Add shift
                  </button>
                </form>
                {shifts.map((shift) => (
                  <article key={shift.id}>
                    <div>
                      <b>{shift.name}</b>
                      <small>
                        {shift.start}–{shift.end} · {shift.graceMinutes} min grace · {shift.employeeCount} assigned
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void mutate(`/attendance/shifts/${shift.id}`, { method: 'DELETE' }, 'Shift removed.')
                      }
                      aria-label={`Delete ${shift.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
                {shifts.length > 0 && (
                  <form className="time-form" onSubmit={assignShift}>
                    <select name="employeeId" required aria-label="Employee">
                      {people.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.firstName} {person.lastName}
                        </option>
                      ))}
                    </select>
                    <select name="shiftId" aria-label="Shift">
                      <option value="">No shift</option>
                      {shifts.map((shift) => (
                        <option key={shift.id} value={shift.id}>
                          {shift.name}
                        </option>
                      ))}
                    </select>
                    <button type="submit">
                      <Save size={16} /> Assign
                    </button>
                  </form>
                )}
              </section>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
