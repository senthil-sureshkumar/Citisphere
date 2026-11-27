'use client';

import { useCallback, useEffect, useState } from 'react';
import { briefingSummary } from './briefing';
import { DecisionQueue, type QueueItem } from './decision-queue';
import { loadHrOverview, type HrOverview, type Loaded, type PlanRow, type Responsibility } from './hr-overview-data';
import { DecisionActivity } from './operations-panels';
import { PlansWaiting } from './plans-waiting';
import { HeadcountCard, MetricTiles, OverviewBriefing, type MetricTile } from './overview-hero';
import { ErrorPanel, LoadingPanel } from './states';
import { Button } from './ui';
import { WorkforceSignals } from './workforce-signal';

// Executives see aggregates only. These are all counts the dashboard summary reports for the organisation.
function tiles(responsibility: Responsibility): MetricTile[] {
  return [
    {
      key: 'departments',
      label: 'Departments',
      note: 'In your scope',
      accent: 'peach',
      value: responsibility.departments,
    },
    {
      key: 'openRoles',
      label: 'Open roles',
      note: 'Approved recruitment demand',
      accent: 'rose',
      value: responsibility.openRoles,
    },
    {
      key: 'openReviews',
      label: 'Open reviews',
      note: 'Current review cycle',
      accent: 'butter',
      value: responsibility.openReviews,
    },
    {
      key: 'approvals',
      label: 'Approvals',
      note: 'Awaiting a decision',
      accent: 'mauve',
      value: responsibility.pendingApprovals,
    },
  ];
}

function queueFor(plans: Loaded<PlanRow[]>): QueueItem[] {
  // Plans that could not be loaded are left out rather than shown as zero.
  if (plans.status !== 'ready') return [];
  return [
    {
      label: 'Workforce plans submitted for a decision',
      count: plans.value.filter((plan) => plan.status === 'SUBMITTED').length,
      href: '/app/decisions',
    },
  ];
}

function summary(overview: HrOverview, queue: QueueItem[]) {
  if (overview.plans.status === 'failed')
    return 'Workforce plans could not be loaded, so decisions waiting for you are not shown.';
  return briefingSummary(queue, overview.insights);
}

/** The executive overview: the organisation in aggregate, the decisions waiting, and the signals behind them. */
export function ExecutiveDashboard() {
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
  const queue = queueFor(overview.plans);

  return (
    <>
      <div className="cl-overview-top">
        <OverviewBriefing
          firstName={overview.firstName}
          organizationName={overview.organizationName}
          summary={summary(overview, queue)}
          actions={
            <>
              <Button href="/app/decisions">Review workforce plans</Button>
              <Button variant="secondary" href="/app/insights">
                Open insights
              </Button>
            </>
          }
        />
        <HeadcountCard responsibility={responsibility} history={overview.history} />
      </div>
      <MetricTiles label="Organisation counts" tiles={tiles(responsibility)} />

      <div className="cl-overview-main">
        <div>
          <PlansWaiting plans={overview.plans} />
          <DecisionQueue items={queue} />
          {overview.plans.status === 'failed' ? (
            <p className="cl-metric-note">Workforce plans could not be loaded, so that item is not shown.</p>
          ) : null}
        </div>
        <WorkforceSignals insights={overview.insights} onRetry={load} insightsHref="/app/insights" />
      </div>
      <DecisionActivity plans={overview.plans} />
    </>
  );
}
