'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, ChevronRight, Clock3, GraduationCap, Target, type LucideIcon } from 'lucide-react';
import { apiGet } from './api';
import { WorkflowEmpty, WorkflowHeading, WorkflowLoading } from './workflow-ui';

type EmployeeProfile = { id: string };
type AttendanceRecord = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status: string;
};
type LeaveBalance = {
  id: string;
  entitled: string;
  used: string;
  pending: string;
  policy: { id: string; name: string };
};
type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  status: string;
  policy: { name: string };
};
type Goal = {
  id: string;
  title: string;
  progress: number;
  status: string;
  targetDate: string;
  employee: { id: string };
};
type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  rating?: number | null;
  completedAt?: string | null;
  employee: { id: string };
};
type Course = {
  id: string;
  title: string;
  durationMinutes: number;
  enrollments: Array<{ id: string; progress: number; status: string }>;
};
type EmployeeAnalyticsState = {
  attendance: AttendanceRecord[];
  balances: LeaveBalance[];
  leaveRequests: LeaveRequest[];
  goals: Goal[];
  reviews: Review[];
  courses: Course[];
};

const initialAnalytics: EmployeeAnalyticsState = {
  attendance: [],
  balances: [],
  leaveRequests: [],
  goals: [],
  reviews: [],
  courses: [],
};

function hoursBetween(record: AttendanceRecord) {
  if (!record.checkOutAt) return 0;
  return Math.max(0, (new Date(record.checkOutAt).getTime() - new Date(record.checkInAt).getTime()) / 3_600_000);
}

function displayStatus(value: string) {
  return value.toLowerCase().replaceAll('_', ' ');
}

export function EmployeeAnalyticsPage({
  onOpen,
  useMyRoutes = false,
}: {
  onOpen?: (route: string) => void;
  useMyRoutes?: boolean;
}) {
  const [employeeAnalytics, setEmployeeAnalytics] = useState(initialAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);

  const loadEmployeeAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [profile, attendance, balances, leaveRequests, goals, reviews, courses] = await Promise.all([
        apiGet<EmployeeProfile>('/profile/me'),
        apiGet<AttendanceRecord[]>('/attendance'),
        apiGet<LeaveBalance[]>('/leave/balances'),
        apiGet<LeaveRequest[]>('/leave/requests?scope=mine'),
        apiGet<Goal[]>('/talent/goals'),
        apiGet<Review[]>('/talent/reviews'),
        apiGet<Course[]>('/talent/courses'),
      ]);
      setEmployeeAnalytics({
        attendance,
        balances,
        leaveRequests,
        goals: goals.filter((goal) => goal.employee.id === profile.id),
        reviews: reviews.filter((review) => review.employee.id === profile.id),
        courses,
      });
      setLoadFailed(false);
      setError('');
    } catch (loadError) {
      setLoadFailed(true);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load your personal analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEmployeeAnalytics();
  }, [loadEmployeeAnalytics]);

  const attendanceSummary = useMemo(() => {
    const now = new Date();
    const monthly = employeeAnalytics.attendance.filter((record) => {
      const date = new Date(record.workDate);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    });
    const completed = monthly.filter((record) => record.checkOutAt);
    return {
      records: monthly.length,
      completed: completed.length,
      hours: completed.reduce((sum, record) => sum + hoursBetween(record), 0),
      completion: monthly.length ? Math.round((completed.length / monthly.length) * 100) : 0,
    };
  }, [employeeAnalytics.attendance]);

  const goalSummary = useMemo(() => {
    const active = employeeAnalytics.goals.filter((goal) => !['COMPLETED', 'CANCELED'].includes(goal.status));
    const completed = employeeAnalytics.goals.filter((goal) => goal.status === 'COMPLETED');
    const average = employeeAnalytics.goals.length
      ? Math.round(
          employeeAnalytics.goals.reduce((sum, goal) => sum + goal.progress, 0) / employeeAnalytics.goals.length,
        )
      : 0;
    return { active, completed, average };
  }, [employeeAnalytics.goals]);

  const learningSummary = useMemo(() => {
    const enrollments = employeeAnalytics.courses.flatMap((course) =>
      course.enrollments.map((enrollment) => ({ ...enrollment, course })),
    );
    const completed = enrollments.filter(
      (enrollment) =>
        enrollment.progress === 100 || enrollment.status === 'COMPLETED' || enrollment.status === 'COMPLETE',
    );
    const average = enrollments.length
      ? Math.round(enrollments.reduce((sum, enrollment) => sum + enrollment.progress, 0) / enrollments.length)
      : 0;
    return { enrollments, completed, average };
  }, [employeeAnalytics.courses]);

  const ratedReviews = employeeAnalytics.reviews.filter((review) => review.rating != null);
  const averageRating = ratedReviews.length
    ? ratedReviews.reduce((sum, review) => sum + Number(review.rating), 0) / ratedReviews.length
    : null;
  const leaveUsed = employeeAnalytics.balances.reduce((sum, balance) => sum + Number(balance.used), 0);
  const openPersonal = (route: string) => onOpen?.(useMyRoutes ? `My ${route}` : route);
  const summaryMetrics: Array<[string, string | number, string, LucideIcon]> = [
    ['Attendance this month', attendanceSummary.records, `${attendanceSummary.completed} completed records`, Clock3],
    ['Recorded hours', attendanceSummary.hours.toFixed(1), 'Completed records this month', Clock3],
    ['Leave used', leaveUsed.toFixed(1), 'Across available policies', CalendarDays],
    ['Goal progress', `${goalSummary.average}%`, `${goalSummary.active.length} active goals`, Target],
    [
      'Review history',
      employeeAnalytics.reviews.length,
      averageRating === null ? 'No ratings recorded' : `${averageRating.toFixed(1)}/5 average`,
      Award,
    ],
    [
      'Learning progress',
      `${learningSummary.average}%`,
      `${learningSummary.completed.length} completed enrollments`,
      GraduationCap,
    ],
  ];

  if (loading) return <WorkflowLoading label="Loading your analytics" />;

  if (loadFailed)
    return (
      <section className="page-surface connected-page employee-analytics">
        <WorkflowHeading
          eyebrow="Personal history"
          title="Employee Analytics"
          copy="Your personal analytics could not be calculated because the underlying records did not load."
          action={
            <button className="notification-refresh" onClick={() => void loadEmployeeAnalytics()}>
              Try again
            </button>
          }
        />
        <div className="security-notice error" role="alert">
          <span>{error}</span>
        </div>
      </section>
    );

  return (
    <section className="page-surface connected-page employee-analytics">
      <WorkflowHeading
        eyebrow="Personal history"
        title="Employee Analytics"
        copy="Your attendance, leave, goals, reviews and learning records—calculated only from your own stored data."
        action={
          <button className="notification-refresh" onClick={() => void loadEmployeeAnalytics()}>
            Refresh
          </button>
        }
      />
      {error && (
        <div className="security-notice error" role="alert">
          <span>{error}</span>
        </div>
      )}
      <div className="live-summary">
        {summaryMetrics.map(([label, value, note, Icon], index) => (
          <article key={String(label)}>
            <span className={['blue', 'green', 'orange'][index % 3]}>
              <Icon size={18} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>

      <div className="employee-analytics-grid">
        <section className="security-card">
          <header>
            <span>
              <Clock3 size={20} />
            </span>
            <div>
              <h3>Attendance history</h3>
              <p>Completion means a stored check-out exists for that workday.</p>
            </div>
          </header>
          <div className="analytics-explanation">
            <b>{attendanceSummary.completion}%</b>
            <span>of this month’s recorded workdays have both check-in and check-out</span>
          </div>
          <div className="audit-brief">
            {employeeAnalytics.attendance.slice(0, 8).map((record) => (
              <article key={record.id}>
                <span>{new Date(record.workDate).toLocaleDateString()}</span>
                <small>
                  {hoursBetween(record).toFixed(1)} hours · {displayStatus(record.status)}
                </small>
              </article>
            ))}
            {!employeeAnalytics.attendance.length && <WorkflowEmpty label="No attendance history yet" />}
          </div>
          <button className="analytics-link" onClick={() => openPersonal('Attendance')}>
            Open attendance <ChevronRight size={15} />
          </button>
        </section>

        <section className="security-card">
          <header>
            <span>
              <CalendarDays size={20} />
            </span>
            <div>
              <h3>Leave usage</h3>
              <p>Stored balances and your request history.</p>
            </div>
          </header>
          <div className="audit-brief">
            {employeeAnalytics.balances.map((balance) => (
              <article key={balance.id}>
                <span>{balance.policy.name}</span>
                <small>
                  {balance.used} used · {balance.pending} pending · {balance.entitled} entitled
                </small>
              </article>
            ))}
            {employeeAnalytics.leaveRequests.slice(0, 5).map((request) => (
              <article key={request.id}>
                <span>
                  {request.policy.name} · {displayStatus(request.status)}
                </span>
                <small>
                  {new Date(request.startDate).toLocaleDateString()}–{new Date(request.endDate).toLocaleDateString()} ·{' '}
                  {request.days} days
                </small>
              </article>
            ))}
            {!employeeAnalytics.balances.length && !employeeAnalytics.leaveRequests.length && (
              <WorkflowEmpty label="No leave history yet" />
            )}
          </div>
          <button className="analytics-link" onClick={() => openPersonal('Leave')}>
            Open leave <ChevronRight size={15} />
          </button>
        </section>

        <section className="security-card">
          <header>
            <span>
              <Target size={20} />
            </span>
            <div>
              <h3>Goals</h3>
              <p>Progress is the value stored on each personal goal.</p>
            </div>
          </header>
          <div className="analytics-progress-list">
            {employeeAnalytics.goals.map((goal) => (
              <article key={goal.id}>
                <div>
                  <b>{goal.title}</b>
                  <small>
                    {displayStatus(goal.status)} · due {new Date(goal.targetDate).toLocaleDateString()}
                  </small>
                </div>
                <strong>{goal.progress}%</strong>
                <i>
                  <span style={{ width: `${goal.progress}%` }} />
                </i>
              </article>
            ))}
            {!employeeAnalytics.goals.length && <WorkflowEmpty label="No goals yet" />}
          </div>
          <button className="analytics-link" onClick={() => openPersonal('Goals')}>
            Open goals <ChevronRight size={15} />
          </button>
        </section>

        <section className="security-card">
          <header>
            <span>
              <Award size={20} />
            </span>
            <div>
              <h3>Performance reviews</h3>
              <p>Only recorded personal review outcomes are shown.</p>
            </div>
          </header>
          <div className="audit-brief">
            {employeeAnalytics.reviews.map((review) => (
              <article key={review.id}>
                <span>{review.cycleName}</span>
                <small>
                  {displayStatus(review.status)} · {review.rating ? `${review.rating}/5` : 'not rated'} ·{' '}
                  {review.completedAt
                    ? `completed ${new Date(review.completedAt).toLocaleDateString()}`
                    : `due ${new Date(review.dueDate).toLocaleDateString()}`}
                </small>
              </article>
            ))}
            {!employeeAnalytics.reviews.length && <WorkflowEmpty label="No review history yet" />}
          </div>
          <button className="analytics-link" onClick={() => openPersonal('Performance')}>
            Open performance <ChevronRight size={15} />
          </button>
        </section>

        <section className="security-card analytics-learning">
          <header>
            <span>
              <GraduationCap size={20} />
            </span>
            <div>
              <h3>Learning</h3>
              <p>Progress from your own course enrollments.</p>
            </div>
          </header>
          <div className="analytics-progress-list">
            {learningSummary.enrollments.map((enrollment) => (
              <article key={enrollment.id}>
                <div>
                  <b>{enrollment.course.title}</b>
                  <small>
                    {displayStatus(enrollment.status)} · {enrollment.course.durationMinutes} minutes
                  </small>
                </div>
                <strong>{enrollment.progress}%</strong>
                <i>
                  <span style={{ width: `${enrollment.progress}%` }} />
                </i>
              </article>
            ))}
            {!learningSummary.enrollments.length && <WorkflowEmpty label="No learning enrollments yet" />}
          </div>
          <button className="analytics-link" onClick={() => openPersonal('Learning')}>
            Open learning <ChevronRight size={15} />
          </button>
        </section>
      </div>
    </section>
  );
}
