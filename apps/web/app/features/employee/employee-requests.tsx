'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  AppButton,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
  formatStatus,
} from '../../ui-foundation';

import type { RoleName } from '../workspace/workspace-role';
import { formatDateTime } from '../shared/format';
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
      <PageHeader
        eyebrow="Live People Operations desk"
        title={role === 'Employee' ? 'My requests' : 'Employee service requests'}
        description="Submit, track and resolve employee questions with explicit ownership, status history and auditable outcomes."
      />
      <FeedbackSurface message={message} />
      {role === 'Employee' && (
        <form className="live-form live-form-grid ui-form-grid" onSubmit={create}>
          <FormField label="Category">
            <Select name="category">
              <option>Employment letter</option>
              <option>Payroll question</option>
              <option>Benefits</option>
              <option>Profile correction</option>
              <option>Workplace support</option>
              <option>Other</option>
            </Select>
          </FormField>
          <FormField label="Priority">
            <Select name="priority">
              <option>NORMAL</option>
              <option>LOW</option>
              <option>HIGH</option>
              <option>URGENT</option>
            </Select>
          </FormField>
          <FormField label="Subject" required className="wide-field">
            <Input name="subject" required maxLength={180} />
          </FormField>
          <FormField label="What do you need?" required className="wide-field">
            <Textarea name="description" required minLength={10} maxLength={4000} />
          </FormField>
          <AppButton>
            <MessageSquare size={16} /> Submit request
          </AppButton>
        </form>
      )}
      {loading ? (
        <LoadingState title="Loading service requests" description="Reading your permitted request history." />
      ) : loadFailed ? (
        <ErrorState
          title="Requests could not be loaded"
          description="Retry to restore your permitted request history."
          action={
            <AppButton
              type="button"
              variant="secondary"
              onClick={() => {
                setMessage('');
                void load();
              }}
            >
              Try again
            </AppButton>
          }
        />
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
                    {formatStatus(item.category)} · {formatStatus(item.priority)}
                  </small>
                  <h3>{item.subject}</h3>
                  <p>{item.description}</p>
                </div>
                <StatusBadge
                  status={item.status}
                  tone={
                    item.priority === 'URGENT' && !['RESOLVED', 'CLOSED'].includes(item.status) ? 'danger' : undefined
                  }
                />
              </header>
              <footer>
                <div>
                  <small>Requested by</small>
                  <b>
                    {item.requester.employee
                      ? `${item.requester.employee.firstName} ${item.requester.employee.lastName}`
                      : item.requester.email}
                  </b>
                  <time>{formatDateTime(item.createdAt)}</time>
                </div>
                {role === 'HR' ? (
                  <div className="request-resolution">
                    <Input
                      aria-label={`Resolution note for ${item.subject}`}
                      value={notes[item.id] ?? item.resolutionNote ?? ''}
                      onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                      placeholder="Add progress or resolution note"
                    />
                    <Select
                      aria-label={`Status for ${item.subject}`}
                      value={item.status}
                      onChange={(event) => void update(item, event.target.value)}
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In progress</option>
                      <option value="WAITING_ON_EMPLOYEE">Waiting on employee</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </Select>
                  </div>
                ) : item.status === 'RESOLVED' ? (
                  <AppButton variant="secondary" onClick={() => void update(item, 'CLOSED')}>
                    Confirm and close
                  </AppButton>
                ) : (
                  <span>{item.resolutionNote || 'People Operations will update this request here.'}</span>
                )}
              </footer>
            </article>
          ))}
          {!rows.length && (
            <EmptyState
              title="No service requests yet"
              description="Submitted requests and their People Operations updates will appear here."
            />
          )}
        </div>
      )}
    </section>
  );
}
