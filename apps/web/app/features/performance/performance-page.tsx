'use client';

import { useMemo, useState } from 'react';
import { Award, Target } from 'lucide-react';
import { AppButton, ErrorState, FeedbackSurface, LoadingState, PageHeader, StatCard, Tabs } from '../../ui-foundation';
import { GoalsPanel } from './goals-panel';
import { CreateGoalDialog, InitiateReviewDialog } from './performance-dialogs';
import { ReviewsPanel } from './reviews-panel';
import { usePerformance } from './use-performance';
import './performance.css';

type View = 'reviews' | 'goals';

export function PerformancePage() {
  const data = usePerformance();
  const [view, setView] = useState<View>('reviews');
  const [dialog, setDialog] = useState<'review' | 'goal' | null>(null);
  const [notice, setNotice] = useState('');

  const stats = useMemo(() => {
    const active = data.reviews.filter((review) => review.status !== 'COMPLETE').length;
    const average = data.goals.length
      ? Math.round(data.goals.reduce((sum, goal) => sum + goal.progress, 0) / data.goals.length)
      : 0;
    return { active, completed: data.reviews.length - active, goals: data.goals.length, average };
  }, [data.reviews, data.goals]);

  if (data.loading && !data.reviews.length && !data.goals.length)
    return <LoadingState title="Loading performance administration" />;
  if (data.error && !data.reviews.length && !data.goals.length)
    return (
      <ErrorState
        title="Performance administration could not be loaded"
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface performance-page">
      <PageHeader
        eyebrow="Performance administration"
        title="Goals and review cycles"
        description="Initiate reviews, advance review stages and maintain employee goals using the governed workflow."
        action={
          <div className="performance-actions">
            <AppButton variant="secondary" onClick={() => setDialog('goal')}>
              <Target size={16} /> New goal
            </AppButton>
            <AppButton onClick={() => setDialog('review')}>
              <Award size={16} /> Initiate review
            </AppButton>
          </div>
        }
      />
      <FeedbackSurface message={notice} tone="success" />
      <FeedbackSurface message={data.error} tone="error" />
      <div className="ui-stat-grid">
        <StatCard label="Reviews in progress" value={stats.active} tone="info" />
        <StatCard label="Reviews complete" value={stats.completed} tone="success" />
        <StatCard label="Goals tracked" value={stats.goals} />
        <StatCard label="Average goal progress" value={`${stats.average}%`} />
      </div>
      <Tabs
        label="Performance views"
        value={view}
        onChange={setView}
        tabs={[
          { value: 'reviews', label: 'Reviews', count: data.reviews.length },
          { value: 'goals', label: 'Goals', count: data.goals.length },
        ]}
      />
      {view === 'reviews' ? (
        <ReviewsPanel
          reviews={data.reviews}
          onAdvance={async (review, fields) => {
            await data.advanceReview(review, fields);
            setNotice('Review advanced.');
          }}
        />
      ) : (
        <GoalsPanel
          goals={data.goals}
          onSave={async (goalId, progress) => {
            await data.updateGoalProgress(goalId, progress);
            setNotice('Goal progress updated.');
          }}
        />
      )}
      {dialog === 'review' && (
        <InitiateReviewDialog
          people={data.people}
          onClose={() => setDialog(null)}
          onSubmit={async (fields) => {
            await data.createReview(fields);
            setNotice('Performance review initiated.');
          }}
        />
      )}
      {dialog === 'goal' && (
        <CreateGoalDialog
          people={data.people}
          onClose={() => setDialog(null)}
          onSubmit={async (fields) => {
            await data.createGoal(fields);
            setNotice('Employee goal created.');
          }}
        />
      )}
    </section>
  );
}
