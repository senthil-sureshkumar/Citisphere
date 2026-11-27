'use client';

import { useCallback, useEffect, useState } from 'react';
import { routeForView } from '../feature-registry';
import { briefingSummary } from './briefing';
import { DecisionQueue, type QueueItem } from './decision-queue';
import { PlansWaiting } from './plans-waiting';
import { loadHrOverview, type HrOverview, type Loaded, type PlanRow, type Responsibility } from './hr-overview-data';
import { AttendanceToday, DecisionActivity, HiringPipeline } from './operations-panels';
import { HeadcountCard, MetricStrip, OverviewBriefing } from './overview-hero';
import { ErrorPanel, LoadingPanel } from './states';
import { WorkforceSignals } from './workforce-signal';

const classicHref = (view: string) => `/#workspace/hr/${routeForView(view)}`;

function queueFor(responsibility: Responsibility, plans: Loaded<PlanRow[]>): QueueItem[] {
  const items: QueueItem[] = [
    {
      label: 'Leave requests to review',
      count: responsibility.pendingApprovals,
      href: '/app/time-leave',
    },
    {
      label: 'Onboarding and offboarding tasks',
      count: responsibility.lifecycleTasks,
      href: classicHref('Onboarding'),
    },
    { label: 'Open performance reviews', count: responsibility.openReviews, href: '/app/performance' },
    { label: 'New applications', count: responsibility.applications, href: '/app/hiring' },
  ];
  // Plans that could not be loaded are left out of the queue rather than shown as zero.
  if (plans.status === 'ready')
    items.push({
      label: 'Workforce plans awaiting an executive decision',
      count: plans.value.filter((plan) => plan.status === 'SUBMITTED').length,
      href: '/app/decisions',
    });
  return items;
}

export function HrDashboard() {
  const [overview, setOverview] = useState<HrOverview | null>(null);

  const load = useCallback(() => {
    setOverview(null);
    loadHrOverview().then(setOverview);
  }, []);
  useEffect(load, [load]);

  if (!overview) return <LoadingPanel label="Loading overview" />;
  if (overview.responsibility.status === 'failed')
    return (
      <ErrorPanel title="The overview could not be loaded" message={overview.responsibility.message} onRetry={load} />
    );

  const responsibility = overview.responsibility.value;
  const queue = queueFor(responsibility, overview.plans);
  return (
    <>
      <div className="cl-overview-top">
        <OverviewBriefing
          firstName={overview.firstName}
          organizationName={overview.organizationName}
          summary={briefingSummary(queue, overview.insights)}
        />
        <HeadcountCard responsibility={responsibility} history={overview.history} />
      </div>
      <MetricStrip responsibility={responsibility} />

      <div className="cl-overview-main">
        <div>
          <PlansWaiting plans={overview.plans} />
          <DecisionQueue items={queue} />
          {overview.plans.status === 'failed' ? (
            <p className="cl-metric-note">Workforce plans could not be loaded, so that item is not shown.</p>
          ) : null}
        </div>
        <WorkforceSignals insights={overview.insights} onRetry={load} />
      </div>

      <div className="cl-overview-operations">
        <HiringPipeline responsibility={responsibility} />
        <AttendanceToday responsibility={responsibility} />
      </div>
      <DecisionActivity plans={overview.plans} />
    </>
  );
}
