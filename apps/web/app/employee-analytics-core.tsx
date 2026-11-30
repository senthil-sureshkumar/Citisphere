'use client';

import { formatDate } from './features/shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, Clock3, GraduationCap, Target } from 'lucide-react';
import { apiGet } from './api';
import {
  AppButton,
  ChartContainer,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProgressDisplay,
  StatCard,
  Timeline,
} from './ui-foundation';

type Attendance = { id: string; workDate: string; checkInAt: string; checkOutAt?: string | null; status: string };
type Balance = { id: string; entitled: string; used: string; pending: string; policy: { name: string } };
type Leave = { id: string; startDate: string; endDate: string; days: string; status: string; policy: { name: string } };
type Goal = { id: string; title: string; progress: number; status: string; targetDate: string };
type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  rating?: number | null;
  completedAt?: string | null;
};
type Course = {
  id: string;
  title: string;
  durationMinutes: number;
  enrollments: Array<{ id: string; progress: number; status: string }>;
};
type Analytics = {
  attendance: Attendance[];
  balances: Balance[];
  leave: Leave[];
  goals: Goal[];
  reviews: Review[];
  courses: Course[];
};

const emptyAnalytics: Analytics = { attendance: [], balances: [], leave: [], goals: [], reviews: [], courses: [] };

function attendanceAnalyticsRange() {
  const to = new Date();
  const from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 5, 1));
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function workedHours(record: Attendance) {
  return record.checkOutAt
    ? Math.max(0, (new Date(record.checkOutAt).getTime() - new Date(record.checkInAt).getTime()) / 3_600_000)
    : 0;
}

export function EmployeeAnalyticsCorePage({ onOpen }: { onOpen?: (route: string) => void }) {
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const attendanceRange = attendanceAnalyticsRange();
      const [attendance, balances, leave, goals, reviews, courses] = await Promise.all([
        apiGet<Attendance[]>(`/attendance?from=${attendanceRange.from}&to=${attendanceRange.to}`),
        apiGet<Balance[]>('/leave/balances'),
        apiGet<Leave[]>('/leave/requests?scope=mine'),
        apiGet<Goal[]>('/talent/goals?scope=mine'),
        apiGet<Review[]>('/talent/reviews?scope=mine'),
        apiGet<Course[]>('/talent/courses?scope=mine'),
      ]);
      setAnalytics({ attendance, balances, leave, goals, reviews, courses });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load personal analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const monthlyAttendance = useMemo(() => {
    const months = new Map<string, { label: string; days: number; hours: number }>();
    analytics.attendance.forEach((record) => {
      const date = new Date(record.workDate);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const current = months.get(key) ?? {
        label: date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        days: 0,
        hours: 0,
      };
      current.days += 1;
      current.hours += workedHours(record);
      months.set(key, current);
    });
    return [...months.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .slice(-6)
      .map(([, value]) => value);
  }, [analytics.attendance]);
  const completedAttendance = analytics.attendance.filter((record) => record.checkOutAt);
  const totalHours = completedAttendance.reduce((sum, record) => sum + workedHours(record), 0);
  const usedLeave = analytics.balances.reduce((sum, balance) => sum + Number(balance.used), 0);
  const pendingLeave = analytics.balances.reduce((sum, balance) => sum + Math.max(0, Number(balance.pending)), 0);
  const availableLeave = analytics.balances.reduce(
    (sum, balance) => sum + Math.max(0, Number(balance.entitled) - Number(balance.used) - Number(balance.pending)),
    0,
  );
  const completedGoals = analytics.goals.filter((goal) => goal.status === 'COMPLETED').length;
  const progressingGoals = analytics.goals.filter((goal) => ['IN_PROGRESS', 'AT_RISK'].includes(goal.status)).length;
  const goalProgress = analytics.goals.length
    ? Math.round(analytics.goals.reduce((sum, goal) => sum + goal.progress, 0) / analytics.goals.length)
    : 0;
  const enrollments = analytics.courses.flatMap((course) =>
    course.enrollments.map((enrollment) => ({ ...enrollment, course })),
  );
  const learningProgress = enrollments.length
    ? Math.round(enrollments.reduce((sum, enrollment) => sum + enrollment.progress, 0) / enrollments.length)
    : 0;
  const completedLearning = enrollments.filter(
    (enrollment) => enrollment.status === 'COMPLETE' || enrollment.progress === 100,
  ).length;
  const completedReviews = analytics.reviews.filter((review) => review.status === 'COMPLETE').length;
  const reviewTimeline = [...analytics.reviews]
    .sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime())
    .map((review) => ({
      id: review.id,
      title: review.cycleName,
      description: review.rating ? `Rating ${review.rating}/5` : 'No final rating recorded',
      time: review.completedAt ? `Completed ${formatDate(review.completedAt)}` : `Due ${formatDate(review.dueDate)}`,
      status: review.status,
    }));

  if (loading) return <LoadingState title="Calculating your personal analytics" />;
  if (error)
    return (
      <section className="page-surface employee-analytics-core">
        <ErrorState
          title="Personal analytics could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  return (
    <section className="page-surface employee-analytics-core">
      <PageHeader
        eyebrow="Personal records only"
        title="My Analytics"
        description="Explainable summaries calculated only from your attendance, leave, goals, reviews and learning records."
        action={
          <AppButton variant="secondary" onClick={() => void load()}>
            Refresh
          </AppButton>
        }
      />
      <div className="ui-stat-grid employee-analytics-stats">
        <StatCard
          label="Attendance"
          value={`${completedAttendance.length}/${analytics.attendance.length}`}
          note={`${totalHours.toFixed(1)} hours · completed / recorded days`}
          icon={<Clock3 />}
        />
        <StatCard
          label="Leave available"
          value={`${availableLeave.toFixed(1)} days`}
          note={`${usedLeave.toFixed(1)} used · ${pendingLeave.toFixed(1)} pending`}
          icon={<CalendarDays />}
        />
        <StatCard
          label="Goal progress"
          value={`${goalProgress}%`}
          note={`${progressingGoals} in progress · ${completedGoals} completed · ${analytics.goals.length} total`}
          icon={<Target />}
          tone="info"
        />
        <StatCard
          label="Reviews"
          value={analytics.reviews.length}
          note={`${completedReviews} completed · ${analytics.reviews.length - completedReviews} current`}
          icon={<Award />}
        />
        <StatCard
          label="Learning"
          value={`${learningProgress}%`}
          note={`${enrollments.length} enrolled · ${completedLearning} completed`}
          icon={<GraduationCap />}
          tone="success"
        />
      </div>

      <div className="employee-analytics-charts">
        <ChartContainer
          title="Attendance trend"
          description="Completed hours grouped from your stored attendance entries for up to six recorded months."
          empty={!monthlyAttendance.length ? <EmptyState title="No attendance trend yet" compact /> : undefined}
          summary={<span>{completedAttendance.length} entries contain both check-in and check-out.</span>}
        >
          <div className="employee-bar-chart" aria-label="Attendance hours by month">
            {monthlyAttendance.map((month) => {
              const max = Math.max(...monthlyAttendance.map((item) => item.hours), 1);
              return (
                <div key={month.label}>
                  <span
                    title={`${month.hours.toFixed(1)} hours`}
                    style={{ height: `${Math.max(8, (month.hours / max) * 100)}%` }}
                  />
                  <b>{month.hours.toFixed(1)}h</b>
                  <small>{month.label}</small>
                </div>
              );
            })}
          </div>
        </ChartContainer>
        <ChartContainer
          title="Goal and learning progress"
          description="Simple averages of the progress stored on your personal goals and course enrollments."
        >
          <div className="employee-progress-stack">
            <ProgressDisplay value={goalProgress} label="Goals" detail={`${analytics.goals.length} recorded`} />
            <ProgressDisplay value={learningProgress} label="Learning" detail={`${enrollments.length} enrolled`} />
          </div>
        </ChartContainer>
      </div>

      <div className="employee-analytics-charts">
        <ChartContainer
          title="Leave usage"
          description="Entitled, used and pending days from each assigned leave balance."
        >
          <div className="employee-progress-stack">
            {analytics.balances.map((balance) => {
              const entitled = Math.max(Number(balance.entitled), 1);
              return (
                <ProgressDisplay
                  key={balance.id}
                  value={(Number(balance.used) / entitled) * 100}
                  label={balance.policy.name}
                  detail={`${balance.used} used · ${Math.max(0, Number(balance.pending))} pending · ${balance.entitled} entitled`}
                />
              );
            })}
            {!analytics.balances.length ? <EmptyState title="No leave balances" compact /> : null}
          </div>
        </ChartContainer>
        <ChartContainer title="Review history" description="Your review cycles, outcomes and recorded ratings.">
          {reviewTimeline.length ? (
            <Timeline items={reviewTimeline} />
          ) : (
            <EmptyState title="No review history" compact />
          )}
        </ChartContainer>
      </div>
      <div className="employee-analytics-actions">
        <AppButton variant="ghost" onClick={() => onOpen?.('Attendance')}>
          Open attendance
        </AppButton>
        <AppButton variant="ghost" onClick={() => onOpen?.('Leave')}>
          Open leave
        </AppButton>
        <AppButton variant="ghost" onClick={() => onOpen?.('Goals & Performance')}>
          Open goals and performance
        </AppButton>
      </div>
    </section>
  );
}
