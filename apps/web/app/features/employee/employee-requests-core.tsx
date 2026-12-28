'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  formatStatus,
} from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

type RequestRow = {
  id: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};
type Filter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_EMPLOYEE' | 'RESOLVED' | 'CLOSED';

export function EmployeeRequestsCorePage() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<RequestRow[]>('/service-requests?scope=mine');
      setRows(result);
      setSelected((current) => (current ? (result.find((item) => item.id === current.id) ?? null) : null));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load requests');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending('create');
    try {
      await apiRequest('/service-requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      await load();
      setMessage('Your request was submitted to People Operations.');
      setTone('success');
    } catch (createError) {
      setMessage(createError instanceof Error ? createError.message : 'Unable to submit request');
      setTone('error');
    } finally {
      setPending(null);
    }
  }
  async function closeRequest() {
    if (!selected) return;
    setPending(selected.id);
    try {
      await apiRequest(`/service-requests/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CLOSED', resolutionNote: selected.resolutionNote }),
      });
      await load();
      setMessage('Request closed.');
      setTone('success');
    } catch (closeError) {
      setMessage(closeError instanceof Error ? closeError.message : 'Unable to close request');
      setTone('error');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <LoadingState title="Loading your requests" />;
  if (error)
    return (
      <section className="page-surface">
        <ErrorState
          title="Requests could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  const visible = filter === 'ALL' ? rows : rows.filter((item) => item.status === filter);
  const filters: Filter[] = ['ALL', 'OPEN', 'IN_PROGRESS', 'WAITING_ON_EMPLOYEE', 'RESOLVED', 'CLOSED'];
  return (
    <section className="page-surface employee-requests-page">
      <PageHeader
        eyebrow="People Operations support"
        title="Requests"
        description="Submit and track your own workplace questions through a persisted, auditable workflow."
      />
      <FeedbackSurface message={message} tone={tone} />
      <details className="ui-disclosure employee-request-disclosure">
        <summary>
          <span>
            <Plus size={18} />
          </span>
          <span>
            <b>Create a new request</b>
            <small>Open the form when you need support from People Operations.</small>
          </span>
        </summary>
        <form className="ui-form-grid employee-request-form" onSubmit={create}>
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
          <FormField label="Subject" required>
            <Input name="subject" required maxLength={180} />
          </FormField>
          <FormField label="What do you need?" required className="wide-field">
            <Textarea name="description" required minLength={10} maxLength={4000} />
          </FormField>
          <AppButton loading={pending === 'create'} loadingLabel="Submitting…">
            <Plus size={16} /> Submit request
          </AppButton>
        </form>
      </details>
      <Tabs
        label="Request status"
        value={filter}
        onChange={setFilter}
        tabs={filters.map((value) => ({
          value,
          label:
            value === 'ALL'
              ? 'All'
              : value
                  .toLowerCase()
                  .replaceAll('_', ' ')
                  .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()),
          count: value === 'ALL' ? rows.length : rows.filter((item) => item.status === value).length,
        }))}
      />
      <DataTable
        label="Request history"
        empty={
          !visible.length ? (
            <EmptyState title="No matching requests" description="Submitted requests and updates will appear here." />
          ) : undefined
        }
      >
        {visible.length ? (
          <table>
            <thead>
              <tr>
                <th>Request</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Updated</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="employee-request-title">
                      <b>{item.subject}</b>
                      <small>{formatStatus(item.category)}</small>
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={item.priority} />
                  </td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>{formatDateTime(item.updatedAt)}</td>
                  <td>
                    <AppButton variant="ghost" onClick={() => setSelected(item)}>
                      View details
                    </AppButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </DataTable>
      <Drawer
        open={Boolean(selected)}
        title={selected?.subject ?? 'Request details'}
        description={selected ? formatStatus(selected.category) : undefined}
        onClose={() => setSelected(null)}
        footer={
          selected?.status === 'RESOLVED' ? (
            <AppButton loading={pending === selected.id} onClick={() => void closeRequest()}>
              Confirm and close
            </AppButton>
          ) : undefined
        }
      >
        {selected ? (
          <div className="employee-detail-stack">
            <StatusBadge status={selected.status} />
            <p>{selected.description}</p>
            <dl className="employee-detail-list">
              <div>
                <dt>Priority</dt>
                <dd>{selected.priority}</dd>
              </div>
              <div>
                <dt>Submitted</dt>
                <dd>{formatDateTime(selected.createdAt)}</dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{formatDateTime(selected.updatedAt)}</dd>
              </div>
              <div>
                <dt>People Operations update</dt>
                <dd>{selected.resolutionNote || 'No response recorded yet.'}</dd>
              </div>
            </dl>
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
