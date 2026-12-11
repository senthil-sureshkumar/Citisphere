'use client';

import { type Balance, type LeavePolicy, type LeaveRequest } from './model';
import { formatDate } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Eye, Plane } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  LoadingState,
  PageHeader,
  SectionHeader,
  Select,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from '../../ui-foundation';
import { PearlDateInput } from '../shared/pearl-controls';

type LeaveTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export function EmployeeLeavePage() {
  const [balances, setBalances] = useState<Balance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [tab, setTab] = useState<LeaveTab>('ALL');
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [balanceRows, requestRows, policyRows] = await Promise.all([
        apiGet<Balance[]>('/leave/balances'),
        apiGet<LeaveRequest[]>('/leave/requests?scope=mine'),
        apiGet<LeavePolicy[]>('/leave/policies'),
      ]);
      setBalances(balanceRows);
      setRequests(requestRows);
      setPolicies(policyRows.filter((policy) => policy.active));
      setSelected((current) => (current ? (requestRows.find((item) => item.id === current.id) ?? null) : null));
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load leave records');
      setTone('error');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending('create');
    try {
      await apiRequest('/leave/requests', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      await load();
      setMessage('Leave request submitted for review.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request leave');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  async function cancel(request: LeaveRequest) {
    setPending(request.id);
    try {
      await apiRequest(`/leave/requests/${request.id}/cancel`, { method: 'PATCH', body: '{}' });
      await load();
      setMessage('Leave request cancelled and the balance was restored.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to cancel request');
      setTone('error');
    } finally {
      setPending(null);
    }
  }

  if (loading) return <LoadingState title="Loading your leave records" />;
  if (loadFailed)
    return (
      <section className="page-surface">
        <ErrorState
          title="Leave could not be loaded"
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  const visible = tab === 'ALL' ? requests : requests.filter((request) => request.status === tab);
  const upcoming = requests.filter(
    (request) => request.status === 'APPROVED' && new Date(request.endDate) >= new Date(),
  );
  const canCancel = (request: LeaveRequest) =>
    request.status === 'PENDING' || (request.status === 'APPROVED' && new Date(request.startDate) > new Date());
  return (
    <section className="page-surface employee-leave-page">
      <PageHeader
        eyebrow="Time away"
        title="Leave"
        description="Review allowances, request time away and follow each decision."
      />
      <FeedbackSurface message={message} tone={tone} />
      {balances.some((balance) => Number(balance.pending) < 0) ? (
        <FeedbackSurface
          tone="error"
          message="A leave balance contains an invalid pending adjustment. The available figure is shown conservatively; People Operations should correct the source balance."
        />
      ) : null}
      <div className="ui-stat-grid leave-balance-cards">
        {balances.map((balance) => {
          const pendingDays = Number(balance.pending);
          const validPendingDays = Math.max(0, pendingDays);
          return (
            <StatCard
              key={balance.id}
              label={balance.policy.name}
              value={`${Math.max(0, Number(balance.entitled) - Number(balance.used) - validPendingDays)} days`}
              note={
                pendingDays < 0
                  ? `${balance.used} used · source balance needs review`
                  : `${balance.used} used${pendingDays ? ` · ${balance.pending} pending` : ''}`
              }
              icon={<Plane size={18} />}
              tone={pendingDays < 0 ? 'warning' : 'success'}
            />
          );
        })}
        {!balances.length && (
          <EmptyState
            title="No leave balances"
            description="People Operations has not assigned leave allowances yet."
            compact
          />
        )}
      </div>
      <section className="employee-leave-current">
        <SectionHeader
          title="Upcoming approved leave"
          description="Future approved requests from your stored leave history."
        />
        {upcoming.length ? (
          <div className="leave-upcoming-list">
            {upcoming.map((request) => (
              <button key={request.id} onClick={() => setSelected(request)}>
                <CalendarDays size={17} />
                <span>
                  <b>{request.policy.name}</b>
                  <small>
                    {formatDate(request.startDate)} – {formatDate(request.endDate)}
                  </small>
                </span>
                <StatusBadge status={request.status} />
              </button>
            ))}
          </div>
        ) : (
          <EmptyState title="No upcoming leave" description="Approved future leave will appear here." compact />
        )}
        {policies.length > 0 && (
          <div className="leave-policy-summary">
            <b>Available policies</b>
            <p>{policies.map((policy) => `${policy.name} (${policy.annualDays} days annually)`).join(' · ')}</p>
          </div>
        )}
      </section>
      <SectionHeader
        title="Request history"
        description="Open a request to review dates, decision details or cancellation availability."
      />
      <Tabs
        label="Leave status"
        value={tab}
        onChange={setTab}
        tabs={(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as LeaveTab[]).map((value) => ({
          value,
          label: value[0] + value.slice(1).toLowerCase(),
          count: value === 'ALL' ? requests.length : requests.filter((item) => item.status === value).length,
        }))}
      />
      <DataTable
        label="Leave request history"
        empty={
          !visible.length ? (
            <EmptyState title="No matching requests" description="No leave requests match this status." compact />
          ) : undefined
        }
      >
        {visible.length ? (
          <table>
            <thead>
              <tr>
                <th>Leave type</th>
                <th>Dates</th>
                <th>Duration</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {visible.map((request) => (
                <tr key={request.id}>
                  <td>{request.policy.name}</td>
                  <td>
                    {formatDate(request.startDate)} – {formatDate(request.endDate)}
                  </td>
                  <td>
                    {request.days} {Number(request.days) === 1 ? 'day' : 'days'}
                  </td>
                  <td>
                    <StatusBadge status={request.status} />
                  </td>
                  <td>
                    <AppButton
                      variant="icon"
                      aria-label={`View ${request.policy.name} leave request`}
                      onClick={() => setSelected(request)}
                    >
                      <Eye size={16} />
                    </AppButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </DataTable>
      <details className="ui-disclosure employee-leave-disclosure">
        <summary>
          <span>
            <Plane size={18} />
          </span>
          <span>
            <b>Apply for leave</b>
            <small>Open the form when you are ready to request time away.</small>
          </span>
        </summary>
        <form className="ui-form-grid employee-leave-form" onSubmit={submit}>
          <FormField label="Leave policy" required>
            <Select name="policyId" required defaultValue="">
              <option value="" disabled>
                Select leave type
              </option>
              {balances.map((balance) => (
                <option value={balance.policy.id} key={balance.id}>
                  {balance.policy.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="From" required>
            <PearlDateInput name="startDate" ariaLabel="Leave from" required />
          </FormField>
          <FormField label="To" required>
            <PearlDateInput name="endDate" ariaLabel="Leave to" required />
          </FormField>
          <FormField label="Reason" required className="wide-field">
            <Textarea name="reason" required maxLength={500} />
          </FormField>
          <AppButton disabled={!balances.length} loading={pending === 'create'} loadingLabel="Submitting…">
            Apply leave
          </AppButton>
        </form>
      </details>
      <Drawer
        open={Boolean(selected)}
        title="Leave request"
        description="Stored request and decision details."
        onClose={() => setSelected(null)}
        footer={
          selected && canCancel(selected) ? (
            <AppButton
              variant="danger"
              loading={pending === selected.id}
              loadingLabel="Cancelling…"
              onClick={() => void cancel(selected)}
            >
              Cancel request
            </AppButton>
          ) : undefined
        }
      >
        {selected && (
          <dl className="employee-detail-list">
            <div>
              <dt>Leave type</dt>
              <dd>{selected.policy.name}</dd>
            </div>
            <div>
              <dt>Dates</dt>
              <dd>
                {formatDate(selected.startDate)} – {formatDate(selected.endDate)}
              </dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>
                {selected.days} {Number(selected.days) === 1 ? 'day' : 'days'}
              </dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{selected.reason}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={selected.status} />
              </dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>{new Date(selected.createdAt).toLocaleString()}</dd>
            </div>
            {selected.decidedAt && (
              <div>
                <dt>Decision time</dt>
                <dd>{new Date(selected.decidedAt).toLocaleString()}</dd>
              </div>
            )}
            {selected.decisionNote && (
              <div>
                <dt>Decision note</dt>
                <dd>{selected.decisionNote}</dd>
              </div>
            )}
          </dl>
        )}
      </Drawer>
    </section>
  );
}
