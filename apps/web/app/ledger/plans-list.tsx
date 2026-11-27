'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../api';
import type { PlanSummary } from './decision-thread-model';
import { PlanForm } from './plan-form';
import { ErrorPanel, LoadingPanel } from './states';
import { Button, Card, EmptyState, StatusChip, type ChipTone } from './ui';

const statusLabel: Record<PlanSummary['status'], string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ARCHIVED: 'Archived',
};

const statusTone: Record<PlanSummary['status'], ChipTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  APPROVED: 'ok',
  REJECTED: 'bad',
  ARCHIVED: 'neutral',
};

export function PlansList() {
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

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
  const form = (
    <section className="cl-panel cl-section" aria-labelledby="new-plan-title">
      <div className="cl-section-head">
        <h2 id="new-plan-title">New plan</h2>
        <Button
          variant={creating ? 'secondary' : 'primary'}
          aria-expanded={creating}
          aria-controls="new-plan-form"
          onClick={() => setCreating((open) => !open)}
        >
          {creating ? 'Close form' : 'Start a plan'}
        </Button>
      </div>
      {creating ? (
        <div id="new-plan-form" className="cl-form-panel">
          <PlanForm
            onCreated={() => {
              setCreating(false);
              load();
            }}
          />
        </div>
      ) : null}
    </section>
  );
  if (plans.length === 0)
    return (
      <>
        <Card>
          <EmptyState title="No workforce plans yet">
            Start a plan to put a headcount target up for a decision.
          </EmptyState>
        </Card>
        {form}
      </>
    );
  return (
    <>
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
              <StatusChip tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusChip>
            </Link>
          </li>
        ))}
      </ul>
      {form}
    </>
  );
}
