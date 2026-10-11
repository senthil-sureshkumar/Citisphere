'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

import type { RoleName } from './workspace-role';
type ServiceRequest = {
  id: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  resolutionNote?: string | null;
  createdAt: string;
  requester: { email: string; employee?: { firstName: string; lastName: string } | null };
};

export function RequestsPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<ServiceRequest[]>([]);
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiGet<ServiceRequest[]>('/service-requests'));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load service requests');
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
    try {
      await apiRequest('/service-requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      setMessage('Your request was submitted to People Operations.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit request');
    }
  }
  async function update(item: ServiceRequest, status: string) {
    try {
      await apiRequest(`/service-requests/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote: notes[item.id] || item.resolutionNote || undefined }),
      });
      setMessage(`Request moved to ${status.toLowerCase().replaceAll('_', ' ')}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update request');
    }
  }
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live People Operations desk"
        title={role === 'Employee' ? 'My requests' : 'Employee service requests'}
        copy="Submit, track and resolve employee questions with explicit ownership, status history and auditable outcomes."
      />
      <Notice text={message} />
      {role === 'Employee' && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Category
            <select name="category">
              <option>Employment letter</option>
              <option>Payroll question</option>
              <option>Benefits</option>
              <option>Profile correction</option>
              <option>Workplace support</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Priority
            <select name="priority">
              <option>NORMAL</option>
              <option>LOW</option>
              <option>HIGH</option>
              <option>URGENT</option>
            </select>
          </label>
          <label className="wide-field">
            Subject
            <input name="subject" required maxLength={180} />
          </label>
          <label className="wide-field">
            What do you need?
            <textarea name="description" required minLength={10} maxLength={4000} />
          </label>
          <button className="button small">
            <MessageSquare size={16} /> Submit request
          </button>
        </form>
      )}
      {loading ? (
        <Loading />
      ) : loadFailed ? (
        <div className="connected-empty" role="alert">
          <MessageSquare size={22} />
          <b>Requests could not be loaded</b>
          <span>Retry to restore your permitted request history.</span>
          <button
            type="button"
            className="button small"
            onClick={() => {
              setMessage('');
              void load();
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="request-workbench">
          {rows.map((item) => (
            <article key={item.id}>
              <header>
                <span>
                  <MessageSquare size={18} />
                </span>
                <div>
                  <small>
                    {item.category} · {item.priority}
                  </small>
                  <h3>{item.subject}</h3>
                  <p>{item.description}</p>
                </div>
                <strong
                  className={
                    item.status === 'RESOLVED' || item.status === 'CLOSED'
                      ? 'healthy'
                      : item.priority === 'URGENT'
                        ? 'attention'
                        : ''
                  }
                >
                  {item.status.replaceAll('_', ' ')}
                </strong>
              </header>
              <footer>
                <div>
                  <small>Requested by</small>
                  <b>
                    {item.requester.employee
                      ? `${item.requester.employee.firstName} ${item.requester.employee.lastName}`
                      : item.requester.email}
                  </b>
                  <time>{new Date(item.createdAt).toLocaleString()}</time>
                </div>
                {role === 'HR' ? (
                  <div className="request-resolution">
                    <input
                      aria-label={`Resolution note for ${item.subject}`}
                      value={notes[item.id] ?? item.resolutionNote ?? ''}
                      onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                      placeholder="Add progress or resolution note"
                    />
                    <select
                      aria-label={`Status for ${item.subject}`}
                      value={item.status}
                      onChange={(event) => void update(item, event.target.value)}
                    >
                      <option>OPEN</option>
                      <option>IN_PROGRESS</option>
                      <option>WAITING_ON_EMPLOYEE</option>
                      <option>RESOLVED</option>
                      <option>CLOSED</option>
                    </select>
                  </div>
                ) : item.status === 'RESOLVED' ? (
                  <button onClick={() => void update(item, 'CLOSED')}>Confirm and close</button>
                ) : (
                  <span>{item.resolutionNote || 'People Operations will update this request here.'}</span>
                )}
              </footer>
            </article>
          ))}
          {!rows.length && <Empty label="No service requests yet" />}
        </div>
      )}
    </section>
  );
}
