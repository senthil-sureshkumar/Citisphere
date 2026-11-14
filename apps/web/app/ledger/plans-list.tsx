'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../api';
import type { PlanSummary } from './decision-thread-model';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';

const statusLabel: Record<PlanSummary['status'], string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ARCHIVED: 'Archived',
};

const statusTone: Record<PlanSummary['status'], string> = {
  DRAFT: '',
  SUBMITTED: 'is-info',
  APPROVED: 'is-ok',
  REJECTED: 'is-bad',
  ARCHIVED: '',
};

export function PlansList() {
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    setPlans(null);
    apiGet<PlanSummary[]>('/workforce-plans')
      .then(setPlans)
      .catch((reason: Error) => setError(reason.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorPanel title="Workforce plans could not be loaded" message={error} onRetry={load} />;
  if (!plans) return <LoadingPanel label="Loading workforce plans" />;
  if (plans.length === 0)
    return (
      <div className="cl-panel">
        <EmptyPanel title="No workforce plans yet">Plans created in the classic Planning view appear here.</EmptyPanel>
      </div>
    );
  return (
    <ul className="cl-plan-list">
      {plans.map((plan) => (
        <li key={plan.id}>
          <Link className="cl-plan-card" href={`/app/decisions/plans/${plan.id}`}>
            <span className="cl-plan-main">
              <strong>{plan.name}</strong>
              <span>
                {plan.department?.name ?? 'Organization'} · {plan.planningPeriodStart.slice(0, 10)} to{' '}
                {plan.planningPeriodEnd.slice(0, 10)}
              </span>
            </span>
            <span className="cl-plan-gap">
              <b>{plan.workforceGap > 0 ? `+${plan.workforceGap}` : plan.workforceGap}</b>
              <small>gap</small>
            </span>
            <span className={`cl-badge ${statusTone[plan.status]}`}>{statusLabel[plan.status]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
