'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { shortDate } from '../shared/format';

type AccessRequest = {
  id: string;
  fullName: string;
  workEmail: string;
  companyName: string;
  companySize: string;
  planInterest?: string | null;
  message?: string | null;
  status: 'NEW' | 'CONTACTED' | 'CLOSED';
  createdAt: string;
};
const STATUSES: AccessRequest['status'][] = ['NEW', 'CONTACTED', 'CLOSED'];

export function AccessRequestsPanel({ token }: { token: string }) {
  const [rows, setRows] = useState<AccessRequest[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await apiRequest<AccessRequest[]>('/platform/access-requests', {}, token));
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load access requests');
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(id: string, status: string) {
    try {
      await apiRequest(`/platform/access-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update request');
    }
  }
  return (
    <section className="company-list-card access-requests-panel">
      <div className="directory-heading">
        <div>
          <p className="eyebrow">Inbound interest</p>
          <h2>Access requests{rows ? ` (${rows.filter((row) => row.status === 'NEW').length} new)` : ''}</h2>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {rows === null && !error && <p>Loading requests…</p>}
      {rows?.length === 0 && <p>No access requests yet.</p>}
      {rows?.map((row) => (
        <article key={row.id} className="access-request-row">
          <div>
            <b>{row.fullName}</b> · {row.companyName} ({row.companySize})
            <small>
              {row.workEmail} · {row.planInterest ?? 'No plan chosen'} · {shortDate(row.createdAt)}
            </small>
            {row.message && <small>{row.message}</small>}
          </div>
          <select
            aria-label={`Status for ${row.companyName}`}
            value={row.status}
            onChange={(event) => void setStatus(row.id, event.target.value)}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </article>
      ))}
    </section>
  );
}
