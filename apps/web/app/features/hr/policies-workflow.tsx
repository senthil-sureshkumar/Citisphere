'use client';

import { formatDate } from '../shared/format';
import { formatStatus } from '../../ui-foundation';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

import type { RoleName } from '../workspace/workspace-role';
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
  acknowledgements: Array<{ id: string }>;
  _count: { acknowledgements: number };
};

export function PoliciesPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<Policy[]>([]);
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setRows(await apiGet<Policy[]>('/policies'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load policies');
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
    const data = Object.fromEntries(new FormData(form));
    setPending('create');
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
    } finally {
      setPending(null);
    }
  }
  async function action(id: string, kind: 'publish' | 'acknowledge') {
    setPending(id);
    try {
      await apiRequest(`/policies/${id}/${kind}`, { method: 'POST', body: '{}' });
      setMessage(kind === 'publish' ? 'Policy published and employees notified.' : 'Acknowledgement recorded.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update policy');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading label="Loading policies" />;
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
          <button className="button small" disabled={pending !== null}>
            {pending === 'create' ? 'Saving…' : 'Save controlled draft'}
          </button>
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
                    {formatStatus(policy.code).replace(/ (And|Of)\b/g, (word) => word.toLowerCase())} · Version{' '}
                    {policy.version}
                  </small>
                  <h3>{policy.title}</h3>
                </div>
                <strong className={policy.status === 'PUBLISHED' ? 'healthy' : ''}>
                  {formatStatus(policy.status)}
                </strong>
              </header>
              <p>{policy.summary}</p>
              <details>
                <summary>Read full policy</summary>
                <div className="policy-body">{policy.content}</div>
              </details>
              <footer>
                <span>
                  {policy._count.acknowledgements} acknowledgement{policy._count.acknowledgements === 1 ? '' : 's'}
                  {policy.publishedAt ? ` · Published ${formatDate(policy.publishedAt)}` : ''}
                </span>
                {role === 'HR' && policy.status === 'DRAFT' ? (
                  <button disabled={pending !== null} onClick={() => void action(policy.id, 'publish')}>
                    {pending === policy.id ? 'Publishing…' : 'Publish and notify'}
                  </button>
                ) : policy.status === 'PUBLISHED' && policy.requiresAcknowledgement && !acknowledged ? (
                  <button disabled={pending !== null} onClick={() => void action(policy.id, 'acknowledge')}>
                    {pending === policy.id ? 'Recording…' : 'I have read and acknowledge'}
                  </button>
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
