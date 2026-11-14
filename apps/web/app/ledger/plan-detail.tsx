'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError, apiGet } from '../api';
import { DecisionThread } from './decision-thread';
import { deriveThreadStages, type PlanSummary, type PlanTrace } from './decision-thread-model';
import { ErrorPanel, LoadingPanel } from './states';

type PlanDetailData = PlanSummary & {
  currentHeadcount: number;
  targetHeadcount: number;
  owner: { email: string; employee?: { firstName: string; lastName: string } | null };
};

const statusTone: Record<PlanSummary['status'], string> = {
  DRAFT: '',
  SUBMITTED: 'is-info',
  APPROVED: 'is-ok',
  REJECTED: 'is-bad',
  ARCHIVED: '',
};

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

export function PlanDetail({ planId }: { planId: string }) {
  const [data, setData] = useState<{ plan: PlanDetailData; trace: PlanTrace } | null>(null);
  const [error, setError] = useState<{ notFound: boolean; message: string } | null>(null);

  const load = useCallback(() => {
    setData(null);
    setError(null);
    const id = encodeURIComponent(planId);
    Promise.all([apiGet<PlanDetailData>(`/workforce-plans/${id}`), apiGet<PlanTrace>(`/workforce-plans/${id}/trace`)])
      .then(([plan, trace]) => setData({ plan, trace }))
      .catch((reason: Error) =>
        setError({ notFound: reason instanceof ApiRequestError && reason.status === 404, message: reason.message }),
      );
  }, [planId]);
  useEffect(load, [load]);

  if (error?.notFound)
    return <ErrorPanel title="This plan was not found" message="It may not exist, or it is outside your access." />;
  if (error) return <ErrorPanel title="The plan could not be loaded" message={error.message} onRetry={load} />;
  if (!data) return <LoadingPanel label="Loading plan" />;

  const { plan, trace } = data;
  const owner = plan.owner.employee
    ? `${plan.owner.employee.firstName} ${plan.owner.employee.lastName}`
    : plan.owner.email;
  return (
    <>
      <p className="cl-crumbs">
        <Link href="/app/decisions">Decisions</Link> / Workforce plan
      </p>
      <header className="cl-page-head">
        <div>
          <h1 className="cl-title">{plan.name}</h1>
          <p className="cl-subtitle">
            {plan.department?.name ?? 'Organization'} · Owner {owner}
          </p>
        </div>
        <Link className="cl-button is-secondary" href="/#workspace/hr/planning">
          Manage in classic Planning
        </Link>
      </header>
      <dl className="cl-plan-facts">
        <div>
          <dt>Baseline</dt>
          <dd>{plan.currentHeadcount}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{plan.targetHeadcount}</dd>
        </div>
        <div>
          <dt>Gap</dt>
          <dd>{signed(plan.workforceGap)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <span className={`cl-badge ${statusTone[plan.status]}`}>
              {plan.status[0] + plan.status.slice(1).toLowerCase()}
            </span>
          </dd>
        </div>
      </dl>
      <div className="cl-section">
        <DecisionThread stages={deriveThreadStages(plan, trace)} />
      </div>
    </>
  );
}
