'use client';

import { formatStatus } from './ui-foundation';
import { useCallback, useEffect, useState } from 'react';
import { Mail, RotateCcw } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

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
                {formatStatus(item.status)}
              </strong>
              {item.status === 'FAILED' && (
                <button disabled={pendingId !== null} onClick={() => void retry(item.id)}>
                  <RotateCcw size={14} /> {pendingId === item.id ? 'Retrying…' : 'Retry'}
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
