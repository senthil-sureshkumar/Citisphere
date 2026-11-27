'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../api';
import { CancelLeaveButton, LeaveRequestForm } from './leave-request-form';
import { Button } from './ui';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';

type Balance = {
  id: string;
  year: number;
  entitled: string;
  used: string;
  pending: string;
  policy: { name: string };
};
type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  policy: { name: string };
};

const day = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const label = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
const tone = (status: string) =>
  status === 'APPROVED' ? 'is-ok' : status === 'REJECTED' ? 'is-bad' : status === 'PENDING' ? 'is-info' : '';
const days = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/** The signed-in employee's own leave balances and requests. The API returns only their own records. */
export function LeaveOverview() {
  const [balances, setBalances] = useState<Balance[] | null>(null);
  const [requests, setRequests] = useState<LeaveRequest[] | null>(null);
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(() => {
    setError('');
    setBalances(null);
    setRequests(null);
    Promise.all([apiGet<Balance[]>('/leave/balances'), apiGet<LeaveRequest[]>('/leave/requests')])
      .then(([balanceRows, requestRows]) => {
        setBalances(balanceRows);
        setRequests(requestRows);
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorPanel title="Your leave could not be loaded" message={error} onRetry={load} />;
  if (!balances || !requests) return <LoadingPanel label="Loading your leave" />;

  return (
    <>
      <section className="cl-panel" aria-labelledby="balances-title">
        <h2 id="balances-title">Balances</h2>
        {balances.length === 0 ? (
          <EmptyPanel title="No leave balances">Leave balances appear here once a policy applies to you.</EmptyPanel>
        ) : (
          <div className="cl-table-wrap" role="region" aria-label="Leave balances table" tabIndex={0}>
            <table className="cl-table">
              <caption className="cl-sr-only">Leave balances for {balances[0]!.year}, in days</caption>
              <thead>
                <tr>
                  <th scope="col">Leave type</th>
                  <th scope="col">Entitled</th>
                  <th scope="col">Used</th>
                  <th scope="col">Pending</th>
                  <th scope="col">Left</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((balance) => {
                  const remaining = Number(balance.entitled) - Number(balance.used) - Number(balance.pending);
                  return (
                    <tr key={balance.id}>
                      <th scope="row">{balance.policy.name}</th>
                      <td>{days(Number(balance.entitled))}</td>
                      <td>{days(Number(balance.used))}</td>
                      <td>{days(Number(balance.pending))}</td>
                      <td>
                        <strong>{days(remaining)}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cl-panel cl-section" aria-labelledby="requests-title">
        <div className="cl-section-head">
          <h2 id="requests-title">Your requests</h2>
          <Button
            variant={requesting ? 'secondary' : 'primary'}
            aria-expanded={requesting}
            aria-controls="leave-request-form"
            onClick={() => setRequesting((open) => !open)}
          >
            {requesting ? 'Close form' : 'Request leave'}
          </Button>
        </div>
        {requesting ? (
          <div id="leave-request-form" className="cl-form-panel">
            <LeaveRequestForm
              onRequested={() => {
                setRequesting(false);
                load();
              }}
            />
          </div>
        ) : null}
        {requests.length === 0 ? (
          <EmptyPanel title="No leave requests">Requests you make appear here with their decision.</EmptyPanel>
        ) : (
          <div className="cl-table-wrap" role="region" aria-label="Leave requests table" tabIndex={0}>
            <table className="cl-table">
              <caption className="cl-sr-only">Your leave requests</caption>
              <thead>
                <tr>
                  <th scope="col">Dates</th>
                  <th scope="col">Type</th>
                  <th scope="col">Days</th>
                  <th scope="col">Status</th>
                  <th scope="col">Note</th>
                  <th scope="col">
                    <span className="cl-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <th scope="row">
                      {day(request.startDate)} to {day(request.endDate)}
                    </th>
                    <td>{request.policy.name}</td>
                    <td>{days(Number(request.days))}</td>
                    <td>
                      <span className={`cl-badge ${tone(request.status)}`}>{label(request.status)}</span>
                    </td>
                    <td>{request.decisionNote || request.reason || 'No note'}</td>
                    <td>
                      {request.status === 'PENDING' ? <CancelLeaveButton id={request.id} onCancelled={load} /> : null}
                    </td>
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
