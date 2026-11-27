'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi } from './data-view';
import { ActionMessage, SelectField, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

type Policy = { id: string; name: string; active?: boolean };

/**
 * Ask for leave. The API checks the balance, overlaps and who must approve; this form only makes sure the dates are in
 * order before sending, and shows any refusal exactly as the API words it.
 */
export function LeaveRequestForm({ onRequested }: { onRequested: () => void }) {
  const policies = useApi<Policy[]>('/leave/policies');
  const action = useAction();
  const [policyId, setPolicyId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');

  const options = (policies.data ?? []).filter((policy) => policy.active !== false);

  async function submit() {
    if (endDate < startDate) {
      setProblem('The end date cannot be before the start date.');
      return;
    }
    setProblem('');
    const ok = await action.run(
      () =>
        apiRequest('/leave/requests', {
          method: 'POST',
          body: JSON.stringify({ policyId, startDate, endDate, reason: reason.trim() }),
        }),
      'Your leave request was sent for a decision.',
    );
    if (ok) {
      setPolicyId('');
      setStartDate('');
      setEndDate('');
      setReason('');
      onRequested();
    }
  }

  if (policies.error) {
    return <p role="alert">Leave types could not be loaded. {policies.error}</p>;
  }

  return (
    <form
      className="cl-form"
      aria-label="Request leave"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <SelectField
        label="Leave type"
        value={policyId}
        onChange={setPolicyId}
        options={options.map((policy) => ({ value: policy.id, label: policy.name }))}
        placeholder="Choose a leave type"
        required
      />
      <div className="cl-form-row">
        <TextField label="First day" type="date" value={startDate} onChange={setStartDate} required />
        <TextField label="Last day" type="date" value={endDate} onChange={setEndDate} required />
      </div>
      <TextAreaField label="Reason" value={reason} onChange={setReason} maxLength={500} required />
      {problem ? (
        <p className="cl-form-error" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || !policyId || !startDate || !endDate || !reason.trim()}>
          {action.saving ? 'Sending…' : 'Send request'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

/** Withdraw a request that has not been decided yet. */
export function CancelLeaveButton({ id, onCancelled }: { id: string; onCancelled: () => void }) {
  const action = useAction();
  async function cancel() {
    const ok = await action.run(
      () => apiRequest(`/leave/requests/${id}/cancel`, { method: 'PATCH' }),
      'The request was cancelled.',
    );
    if (ok) onCancelled();
  }
  return (
    <>
      <Button variant="ghost" disabled={action.saving} onClick={() => void cancel()}>
        {action.saving ? 'Cancelling…' : 'Cancel request'}
      </Button>
      {action.error ? (
        <p className="cl-form-error" role="alert">
          {action.error}
        </p>
      ) : null}
    </>
  );
}
