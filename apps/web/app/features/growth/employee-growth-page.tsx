'use client';

import { AppButton, ErrorState, LoadingState } from '../../ui-foundation';
import { GoalsView } from './goals-view';
import { LearningView } from './learning-view';
import { PerformanceView } from './performance-view';
import { useGrowth } from './use-growth';

export function EmployeeGrowthPage({ view }: { view: string }) {
  const mode = view.includes('Learning') ? 'learning' : view.includes('Performance') ? 'performance' : 'goals';
  const growth = useGrowth();
  if (growth.loading) return <LoadingState title="Loading your growth records" />;
  if (growth.loadError)
    return (
      <section className="page-surface employee-growth-page">
        <ErrorState
          title="Growth records could not be loaded"
          description={growth.loadError}
          action={<AppButton onClick={() => void growth.load()}>Try again</AppButton>}
        />
      </section>
    );
  if (mode === 'performance') return <PerformanceView g={growth} />;
  if (mode === 'learning') return <LearningView g={growth} />;
  return <GoalsView g={growth} />;
}
