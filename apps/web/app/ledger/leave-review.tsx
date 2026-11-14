'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest, type ApiDashboard } from '../api';
import type { Loaded, Responsibility } from './hr-overview-data';
import { AttendanceToday } from './operations-panels';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';

type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  policy: { name: string };
  employee: { firstName: string; lastName: string; jobTitle: string };
};
type Decision = 'APPROVED' | 'REJECTED';

const day = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const label = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
const tone = (status: string) =>
  status === 'APPROVED' ? 'is-ok' : status === 'REJECTED' ? 'is-bad' : status === 'PENDING' ? 'is-info' : '';
const fullName = (request: LeaveRequest) => `${request.employee.firstName} ${request.employee.lastName}`;
const SHOWN_DECIDED = 10;

/** One request waiting for a decision. The API decides who may approve it; a refusal is shown, not hidden. */
function PendingRequest({ request, onDecided }: { request: LeaveRequest; onDecided: (message: string) => void }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState<Decision | null>(null);
  const [error, setError] = useState('');
  const name = fullName(request);
  const noteId = `note-${request.id}`;

  async function decide(decision: Decision) {
    setSaving(decision);
    setError('');
    try {
      await apiRequest(`/leave/requests/${request.id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, note: note.trim() }),
      });
      onDecided(`${decision === 'APPROVED' ? 'Approved' : 'Rejected'} ${name}’s leave request.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The decision could not be saved.');
      setSaving(null);
    }
  }

  return (
    <li className="cl-review-item">
      <div className="cl-review-main">
        <strong>{name}</strong>
        <span>{request.employee.jobTitle}</span>
        <span>
          {request.policy.name} · {day(request.startDate)} to {day(request.endDate)} · {Number(request.days)}{' '}
          {Number(request.days) === 1 ? 'day' : 'days'}
        </span>
        {request.reason ? <span>Reason: {request.reason}</span> : null}
      </div>
      <div className="cl-review-actions">
        <div className="cl-field">
          <label htmlFor={noteId}>Note for {name} (optional)</label>
          <input
            id={noteId}
            type="text"
            maxLength={500}
            autoComplete="off"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <div className="cl-review-buttons">
          <button className="cl-button" disabled={saving !== null} onClick={() => void decide('APPROVED')}>
            {saving === 'APPROVED' ? 'Approving…' : 'Approve'}
            <span className="cl-sr-only"> {name}’s request</span>
          </button>
          <button className="cl-button is-secondary" disabled={saving !== null} onClick={() => void decide('REJECTED')}>
            {saving === 'REJECTED' ? 'Rejecting…' : 'Reject'}
            <span className="cl-sr-only"> {name}’s request</span>
          </button>
        </div>
        {error ? (
          <p className="cl-review-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** Leave requests across the organisation for HR to decide, with today's attendance beside them. */
export function LeaveReview() {
  const [requests, setRequests] = useState<LeaveRequest[] | null>(null);
  const [responsibility, setResponsibility] = useState<Loaded<Responsibility> | null>(null);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const load = useCallback(() => {
    setError('');
    apiGet<LeaveRequest[]>('/leave/requests')
      .then(setRequests)
      .catch((reason: Error) => setError(reason.message));
    apiGet<ApiDashboard>('/dashboard')
      .then((dashboard) =>
        setResponsibility(
          dashboard.responsibility
            ? { status: 'ready', value: dashboard.responsibility }
            : { status: 'failed', message: 'No summary was returned.' },
        ),
      )
      .catch((reason: Error) => setResponsibility({ status: 'failed', message: reason.message }));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorPanel title="Leave requests could not be loaded" message={error} onRetry={load} />;
  if (!requests) return <LoadingPanel label="Loading leave requests" />;

  const pending = requests.filter((request) => request.status === 'PENDING');
  const decided = requests.filter((request) => request.status !== 'PENDING');

  return (
    <>
      <p className="cl-sr-only" role="status">
        {announcement}
      </p>
      <div className="cl-overview-main">
        <section className="cl-panel" aria-labelledby="pending-title">
          <h2 id="pending-title">Waiting for a decision</h2>
          {pending.length === 0 ? (
            <EmptyPanel title="Nothing is waiting">Every leave request has a decision.</EmptyPanel>
          ) : (
            <ul className="cl-review-list">
              {pending.map((request) => (
                <PendingRequest
                  key={request.id}
                  request={request}
                  onDecided={(message) => {
                    setAnnouncement(message);
                    load();
                  }}
                />
              ))}
            </ul>
          )}
        </section>
        {responsibility?.status === 'ready' ? (
          <AttendanceToday responsibility={responsibility.value} />
        ) : responsibility?.status === 'failed' ? (
          <ErrorPanel title="Attendance could not be loaded" message={responsibility.message} />
        ) : (
          <LoadingPanel label="Loading attendance" />
        )}
      </div>

      <section className="cl-panel cl-section" aria-labelledby="decided-title">
        <h2 id="decided-title">Recent decisions</h2>
        {decided.length === 0 ? (
          <EmptyPanel title="No decisions yet">Decided requests appear here.</EmptyPanel>
        ) : (
          <div className="cl-table-wrap" role="region" aria-label="Recent leave decisions table" tabIndex={0}>
            <table className="cl-table">
              <caption className="cl-sr-only">The {SHOWN_DECIDED} most recent leave decisions</caption>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Dates</th>
                  <th scope="col">Type</th>
                  <th scope="col">Days</th>
                  <th scope="col">Status</th>
                  <th scope="col">Note</th>
                </tr>
              </thead>
              <tbody>
                {decided.slice(0, SHOWN_DECIDED).map((request) => (
                  <tr key={request.id}>
                    <th scope="row">
                      <strong>{fullName(request)}</strong>
                      <small>{request.employee.jobTitle}</small>
                    </th>
                    <td>
                      {day(request.startDate)} to {day(request.endDate)}
                    </td>
                    <td>{request.policy.name}</td>
                    <td>{Number(request.days)}</td>
                    <td>
                      <span className={`cl-badge ${tone(request.status)}`}>{label(request.status)}</span>
                    </td>
                    <td>{request.decisionNote || 'No note'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
