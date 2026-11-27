'use client';

import { apiRequest } from '../api';
import { useAction } from './forms';
import { Button } from './ui';

const ORDER = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'] as const;
const VERB: Record<string, string> = {
  VALIDATING: 'Send for validation',
  READY: 'Mark ready',
  APPROVED: 'Approve',
  PAID: 'Mark paid',
};

/**
 * Move a payroll run to its next stage. The person who prepared a run cannot approve it; the API enforces that and
 * its refusal is shown as written. A paid run has no next stage.
 */
export function PayrollStep({
  id,
  period,
  status,
  onChanged,
}: {
  id: string;
  period: string;
  status: string;
  onChanged: () => void;
}) {
  const action = useAction();
  const index = ORDER.indexOf(status as (typeof ORDER)[number]);
  const next = index >= 0 ? ORDER[index + 1] : undefined;
  if (!next) return <span>No further step</span>;

  async function advance() {
    const ok = await action.run(
      () => apiRequest(`/payroll/runs/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
      'Status changed.',
    );
    if (ok) onChanged();
  }
  return (
    <>
      <Button variant="secondary" disabled={action.saving} onClick={() => void advance()}>
        {action.saving ? 'Saving…' : VERB[next]}
        <span className="cl-sr-only"> for pay period {period}</span>
      </Button>
      {action.error ? (
        <p className="cl-form-error" role="alert">
          {action.error}
        </p>
      ) : null}
    </>
  );
}
