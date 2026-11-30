'use client';

import { formatDate } from './features/shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3 } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

import type { RoleName } from './workspace-role';
import { EmployeeAttendancePage } from './employee-time-core';
import { EmployeeLeavePage } from './features/time/leave-page';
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
type Attendance = { id: string; workDate: string; checkInAt: string; checkOutAt?: string | null; status: string };

export function LeavePage({ role, personal = false }: { role: RoleName; personal?: boolean }) {
  if (personal || role === 'Employee') return <EmployeeLeavePage />;
  return <LegacyLeavePage role={role} personal={personal} />;
}

function LegacyLeavePage({ role, personal = false }: { role: RoleName; personal?: boolean }) {
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, r] = await Promise.all([
        apiGet<Balance[]>('/leave/balances'),
        apiGet<LeaveRequest[]>(personal ? '/leave/requests?scope=mine' : '/leave/requests'),
      ]);
      setBalances(b);
      setRequests(r);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load leave records');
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
  const selfService = personal || role === 'Employee';
  const statusCounts = requests.reduce<Record<string, number>>((counts, request) => {
    counts[request.status] = (counts[request.status] ?? 0) + 1;
    return counts;
  }, {});
  const availableStatuses = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].filter(
    (status) => status === 'ALL' || (statusCounts[status] ?? 0) > 0,
  );
  const visibleRequests =
    statusFilter === 'ALL' ? requests : requests.filter((request) => request.status === statusFilter);
  return (
    <section className="page-surface connected-page leave-center">
      <Heading
        eyebrow="Time away"
        title={selfService ? 'My leave' : 'Leave requests'}
        copy={
          selfService
            ? 'Plan time away, check policy balances and follow every request from submission to decision.'
            : 'Review time-away requests with policy balance, dates and employee context. Attendance is managed separately.'
        }
      />
      <Notice text={message} />
      <div className="section-list-heading leave-section-heading">
        <div>
          <small>Available balances</small>
          <h3>Your leave allowances</h3>
        </div>
      </div>
      {loading ? (
        <Loading />
      ) : balances.length ? (
        <div className="leave-balance-grid">
          {balances.map((balance) => {
            const available = Number(balance.entitled) - Number(balance.used) - Number(balance.pending);
            return (
              <article key={balance.id}>
                <span className="green">
                  <CalendarDays size={18} />
                </span>
                <div>
                  <small>{balance.policy.name}</small>
                  <b>{available} days available</b>
                  <em>
                    {balance.used} used
                    {Number(balance.pending) > 0 ? ` · ${balance.pending} pending` : ''}
                  </em>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty label="No leave balances are assigned yet" />
      )}
      <div className="section-list-heading leave-section-heading">
        <div>
          <small>Apply leave</small>
          <h3>Request time away</h3>
        </div>
      </div>
      <form className="live-form live-leave-form" onSubmit={submit} aria-label="Apply for leave">
        <label>
          Leave policy
          <select name="policyId" required disabled={!balances.length}>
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
        <button className="button small" disabled={!balances.length}>
          Apply Leave
        </button>
      </form>
      <div className="section-list-heading leave-section-heading">
        <div>
          <small>Request history</small>
          <h3>Your leave requests</h3>
        </div>
      </div>
      {requests.length > 0 && (
        <div className="notification-filters leave-filters" aria-label="Leave request status filters">
          {availableStatuses.map((status) => (
            <button
              type="button"
              key={status}
              className={statusFilter === status ? 'active' : ''}
              onClick={() => setStatusFilter(status)}
            >
              {status[0] + status.slice(1).toLowerCase()}
              <span>{status === 'ALL' ? requests.length : statusCounts[status]}</span>
            </button>
          ))}
        </div>
      )}
      {!loading && (
        <div className="live-request-list">
          {visibleRequests.map((r) => (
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
                  {formatDate(r.startDate)} – {formatDate(r.endDate)} · {r.days} days
                </small>
                <em>{r.reason}</em>
              </div>
              <strong className={r.status === 'APPROVED' ? 'healthy' : r.status === 'REJECTED' ? 'attention' : ''}>
                {r.status}
              </strong>
              {selfService && r.status === 'PENDING' && (
                <footer>
                  <button type="button" className="danger-action" onClick={() => void cancel(r.id)}>
                    Cancel request
                  </button>
                </footer>
              )}
              {!selfService && r.status === 'PENDING' && (
                <footer>
                  <button type="button" className="danger-action" onClick={() => void decide(r.id, 'REJECTED')}>
                    Reject
                  </button>
                  <button type="button" className="button small" onClick={() => void decide(r.id, 'APPROVED')}>
                    Approve
                  </button>
                </footer>
              )}
            </article>
          ))}
          {!visibleRequests.length && (
            <Empty label={requests.length ? 'No leave requests match this filter' : 'No leave requests yet'} />
          )}
        </div>
      )}
    </section>
  );
}

export function AttendancePage() {
  return <EmployeeAttendancePage />;
}

export function LegacyAttendancePage() {
  const [today, setToday] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, h] = await Promise.all([
        apiGet<Attendance | null>('/attendance/today'),
        apiGet<Attendance[]>('/attendance'),
      ]);
      setToday(t);
      setHistory(h);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load attendance');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function act(kind: 'check-in' | 'check-out') {
    setUpdating(true);
    try {
      await apiRequest(`/attendance/${kind}`, { method: 'POST', body: '{}' });
      setMessage(kind === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Attendance update failed');
    } finally {
      setUpdating(false);
    }
  }
  const now = new Date();
  const monthly = history.filter((item) => {
    const date = new Date(item.workDate);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  const completed = monthly.filter((item) => item.checkOutAt);
  const monthlyHours = completed.reduce(
    (total, item) => total + (new Date(item.checkOutAt!).getTime() - new Date(item.checkInAt).getTime()) / 3_600_000,
    0,
  );
  const todayHours =
    today?.checkOutAt && today.checkInAt
      ? (new Date(today.checkOutAt).getTime() - new Date(today.checkInAt).getTime()) / 3_600_000
      : null;
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live workday"
        title="Today’s attendance"
        copy="Record today’s working time and review your production attendance history."
        action={
          !today ? (
            <button
              type="button"
              className="button small"
              disabled={loading || updating}
              onClick={() => void act('check-in')}
            >
              <Clock3 size={16} /> Check in
            </button>
          ) : !today.checkOutAt ? (
            <button
              type="button"
              className="button small"
              disabled={loading || updating}
              onClick={() => void act('check-out')}
            >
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
          ['Check out', today?.checkOutAt ? new Date(today.checkOutAt).toLocaleTimeString() : 'Not recorded', 'Today'],
          ['Days this month', String(monthly.length), 'Recorded workdays'],
          ['Hours this month', monthlyHours.toFixed(1), `${completed.length} completed days`],
        ].map(([l, v, n], i) => (
          <article key={l}>
            <span className={i === 0 ? 'green' : 'blue'}>
              <Clock3 size={18} />
            </span>
            <small>{l}</small>
            <b>{v}</b>
            <em>{n}</em>
          </article>
        ))}
      </div>
      {todayHours !== null && <p className="attendance-today-total">Today’s recorded hours: {todayHours.toFixed(1)}</p>}
      <div className="section-list-heading">
        <div>
          <small>Attendance history</small>
          <h3>Recorded workdays</h3>
        </div>
      </div>
      {loading ? (
        <Loading />
      ) : (
        <div className="live-request-list">
          {history.map((h) => (
            <article key={h.id}>
              <span>
                <Clock3 size={17} />
              </span>
              <div>
                <b>{formatDate(h.workDate)}</b>
                <small>
                  {new Date(h.checkInAt).toLocaleTimeString()}{' '}
                  {h.checkOutAt ? `– ${new Date(h.checkOutAt).toLocaleTimeString()}` : '– Active'}
                </small>
              </div>
              <strong className="healthy">{h.status}</strong>
            </article>
          ))}
          {!history.length && <Empty label="No attendance records yet" />}
        </div>
      )}
    </section>
  );
}
