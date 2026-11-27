'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { ActionMessage, TextAreaField, useAction } from './forms';
import { Button } from './ui';

type Status = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';

/**
 * Move a workforce plan along its lifecycle. Which step is offered follows the plan's status; who may take it is the
 * API's decision (a plan's proposer cannot approve it), and a refusal is shown as the API words it.
 */
export function PlanActions({ planId, status, onChanged }: { planId: string; status: Status; onChanged: () => void }) {
  const action = useAction();
  const [reason, setReason] = useState('');
  const id = encodeURIComponent(planId);

  async function post(path: string, body: Record<string, unknown> | undefined, success: string) {
    const ok = await action.run(
      () => apiRequest(`/workforce-plans/${id}/${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
      success,
    );
    if (ok) {
      setReason('');
      onChanged();
    }
  }

  if (status === 'ARCHIVED') return null;

  return (
    <section className="cl-panel cl-section" aria-labelledby="plan-actions-title">
      <h2 id="plan-actions-title">Next step</h2>
      {status === 'DRAFT' ? (
        <>
          <p>This plan is a draft. Submit it when the target and period are ready for a decision.</p>
          <div className="cl-form-actions">
            <Button disabled={action.saving} onClick={() => void post('submit', undefined, 'The plan was submitted.')}>
              {action.saving ? 'Submitting…' : 'Submit for decision'}
            </Button>
          </div>
        </>
      ) : null}
      {status === 'SUBMITTED' ? (
        <div className="cl-form">
          <p>This plan is waiting for a decision. A reason is kept with the decision.</p>
          <TextAreaField label="Reason" value={reason} onChange={setReason} maxLength={500} required />
          <div className="cl-form-actions">
            <Button
              disabled={action.saving || !reason.trim()}
              onClick={() => void post('approve', { reason: reason.trim() }, 'The plan was approved.')}
            >
              Approve
            </Button>
            <Button
              variant="danger"
              disabled={action.saving || !reason.trim()}
              onClick={() => void post('reject', { reason: reason.trim() }, 'The plan was rejected.')}
            >
              Reject
            </Button>
          </div>
        </div>
      ) : null}
      {status === 'APPROVED' || status === 'REJECTED' ? (
        <>
          <p>This plan has been decided. Archive it when it no longer needs attention.</p>
          <div className="cl-form-actions">
            <Button
              variant="secondary"
              disabled={action.saving}
              onClick={() => void post('archive', undefined, 'The plan was archived.')}
            >
              {action.saving ? 'Archiving…' : 'Archive plan'}
            </Button>
          </div>
        </>
      ) : null}
      <ActionMessage state={action} />
    </section>
  );
}
