'use client';

import { AppButton, DataTable, EmptyState, StatusBadge, formatStatus } from '../../ui-foundation';
import { Pager } from '../shared/pager';
import '../shared/record-form.css';
import { useCallback, useEffect, useState } from 'react';
import { Mail, RotateCcw } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';
import { formatDateTime } from '../shared/format';

const PAGE_SIZE = 15;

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

export function EmailOperationsPage() {
  const [data, setData] = useState<EmailDeliverySummary | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [{ status, page }, setFilter] = useState({ status: '', page: 1 });
  const [pendingId, setPendingId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiGet<EmailDeliverySummary>('/email-delivery/summary'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load email delivery');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function retry(id: string) {
    setPendingId(id);
    try {
      await apiRequest(`/email-delivery/${id}/retry`, { method: 'POST', body: '{}' });
      setMessage('Email safely requeued for delivery.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to retry delivery');
    } finally {
      setPendingId(null);
    }
  }
  const rows = (data?.recent ?? []).filter((item) => !status || item.status === status);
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
      {loading ? (
        <Loading label="Loading email delivery" />
      ) : !data ? (
        <Empty label="Email delivery is unavailable" />
      ) : (
        <>
          <div className="table-filter">
            <select
              aria-label="Filter by delivery status"
              value={status}
              onChange={(event) => setFilter({ status: event.target.value, page: 1 })}
            >
              <option value="">All statuses</option>
              {['SENT', 'PENDING', 'PROCESSING', 'FAILED'].map((value) => (
                <option key={value} value={value}>
                  {formatStatus(value)}
                </option>
              ))}
            </select>
          </div>
          <DataTable
            label="Email delivery"
            empty={
              rows.length ? undefined : (
                <EmptyState title="No email delivery records" description="Nothing matches this view." compact />
              )
            }
          >
            <table>
              <thead>
                <tr>
                  <th>Message</th>
                  <th>Recipient</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.subject}</strong>
                      <small>{formatStatus(item.template)}</small>
                      {item.lastError && <small>{item.lastError}</small>}
                    </td>
                    <td>{item.recipient}</td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      {item.status === 'FAILED' && (
                        <AppButton
                          variant="secondary"
                          loading={pendingId === item.id}
                          loadingLabel="Retrying…"
                          disabled={pendingId !== null}
                          onClick={() => void retry(item.id)}
                        >
                          <RotateCcw size={14} /> Retry
                        </AppButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
          <Pager
            page={page}
            pageSize={PAGE_SIZE}
            total={rows.length}
            onChange={(next) => setFilter({ status, page: next })}
          />
        </>
      )}
    </section>
  );
}
