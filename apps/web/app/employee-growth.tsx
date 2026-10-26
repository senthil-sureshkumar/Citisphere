'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, CalendarDays, GraduationCap, Plus, Target } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import {
  AppButton,
  Drawer,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  ProgressDisplay,
  SectionHeader,
  StatCard,
  StatusBadge,
  Textarea,
  Timeline,
} from './ui-foundation';

type Goal = {
  id: string;
  title: string;
  description: string;
  successCriteria?: string | null;
  source: 'PERSONAL' | 'ASSIGNED';
  progress: number;
  status: string;
  targetDate: string;
};
type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  selfSummary?: string | null;
  managerSummary?: string | null;
  rating?: number | null;
  completedAt?: string | null;
};
type Enrollment = { id: string; progress: number; status: string };
type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: string;
  enrollments: Enrollment[];
};

function dueStatus(value: string, completed: boolean) {
  if (completed) return { label: 'Completed', tone: 'success' as const };
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: 'danger' as const };
  if (days <= 7) return { label: `Due in ${days}d`, tone: 'warning' as const };
  return { label: `Due ${new Date(value).toLocaleDateString()}`, tone: 'info' as const };
}

export function EmployeeGrowthPage({ view }: { view: string }) {
  const mode = view.includes('Learning') ? 'learning' : view.includes('Performance') ? 'performance' : 'goals';
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [progress, setProgress] = useState(0);
  const [selfSummary, setSelfSummary] = useState('');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [createError, setCreateError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [goalRows, reviewRows, courseRows] = await Promise.all([
        apiGet<Goal[]>('/talent/goals?scope=mine'),
        apiGet<Review[]>('/talent/reviews?scope=mine'),
        apiGet<Course[]>('/talent/courses?scope=mine'),
      ]);
      setGoals(goalRows);
      setReviews(reviewRows);
      setCourses(courseRows);
      setSelectedGoal((current) => (current ? (goalRows.find((item) => item.id === current.id) ?? null) : null));
      setSelectedReview((current) => (current ? (reviewRows.find((item) => item.id === current.id) ?? null) : null));
      setSelectedCourse((current) => (current ? (courseRows.find((item) => item.id === current.id) ?? null) : null));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your growth records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const activeGoals = goals.filter((goal) => !['COMPLETED', 'CANCELED'].includes(goal.status));
  const completeGoals = goals.filter((goal) => goal.status === 'COMPLETED');
  const goalAverage = goals.length ? Math.round(goals.reduce((sum, goal) => sum + goal.progress, 0) / goals.length) : 0;
  const enrollments = courses.flatMap((course) => course.enrollments.map((enrollment) => ({ ...enrollment, course })));
  const learningAverage = enrollments.length
    ? Math.round(enrollments.reduce((sum, item) => sum + item.progress, 0) / enrollments.length)
    : 0;
  const sortedReviews = useMemo(
    () => [...reviews].sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime()),
    [reviews],
  );

  async function updateGoal() {
    if (!selectedGoal) return;
    setPendingId(selectedGoal.id);
    try {
      await apiRequest(`/talent/goals/${selectedGoal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ progress }),
      });
      await load();
      setMessage('Goal progress updated.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update goal');
      setTone('error');
    } finally {
      setPendingId(null);
    }
  }

  async function createGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setCreatingGoal(true);
    setCreateError('');
    setMessage('');
    try {
      await apiRequest('/talent/goals/mine', {
        method: 'POST',
        body: JSON.stringify({
          title: String(data.get('title') ?? '').trim(),
          description: String(data.get('description') ?? '').trim(),
          successCriteria: String(data.get('successCriteria') ?? '').trim(),
          targetDate: String(data.get('targetDate') ?? ''),
        }),
      });
      await load();
      form.reset();
      setCreateOpen(false);
      setMessage('Your personal goal was created.');
      setTone('success');
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create your goal');
    } finally {
      setCreatingGoal(false);
    }
  }

  async function submitReview() {
    if (!selectedReview || !selfSummary.trim()) return;
    setPendingId(selectedReview.id);
    try {
      await apiRequest(`/talent/reviews/${selectedReview.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'MANAGER_REVIEW', summary: selfSummary.trim() }),
      });
      await load();
      setSelfSummary('');
      setMessage('Your self-review was submitted to your manager.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit self-review');
      setTone('error');
    } finally {
      setPendingId(null);
    }
  }

  async function enroll(courseId: string) {
    setPendingId(courseId);
    try {
      await apiRequest('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId }) });
      await load();
      setMessage('Course enrollment created.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to enroll');
      setTone('error');
    } finally {
      setPendingId(null);
    }
  }

  async function updateCourse() {
    const enrollment = selectedCourse?.enrollments[0];
    if (!enrollment) return;
    setPendingId(enrollment.id);
    try {
      await apiRequest(`/talent/enrollments/${enrollment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ progress }),
      });
      await load();
      setMessage('Learning progress updated.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update learning progress');
      setTone('error');
    } finally {
      setPendingId(null);
    }
  }

  if (loading) return <LoadingState title="Loading your growth records" />;
  if (loadError)
    return (
      <section className="page-surface employee-growth-page">
        <ErrorState
          title="Growth records could not be loaded"
          description={loadError}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  if (mode === 'performance')
    return (
      <section className="page-surface employee-growth-page">
        <PageHeader
          eyebrow="Review history"
          title="Performance"
          description="Follow current review cycles and read feedback recorded in your own review history."
        />
        <FeedbackSurface message={message} tone={tone} />
        {sortedReviews.length ? (
          <Timeline
            items={sortedReviews.map((review) => ({
              id: review.id,
              title: review.cycleName,
              description: review.rating ? `Recorded rating ${review.rating}/5` : 'No final rating recorded',
              time: review.completedAt
                ? `Completed ${new Date(review.completedAt).toLocaleDateString()}`
                : `Due ${new Date(review.dueDate).toLocaleDateString()}`,
              status: review.status,
            }))}
          />
        ) : (
          <EmptyState title="No performance reviews" description="Assigned review cycles will appear here." />
        )}
        <div className="employee-review-list">
          {sortedReviews.map((review) => (
            <button
              key={review.id}
              className="employee-review-row"
              type="button"
              onClick={() => setSelectedReview(review)}
            >
              <span>
                <Award size={18} />
              </span>
              <div className="employee-review-summary">
                <b>{review.cycleName}</b>
                <small>Due {new Date(review.dueDate).toLocaleDateString()}</small>
              </div>
              <span className="employee-review-state">
                <StatusBadge status={review.status} />
              </span>
              <strong className="employee-review-rating">
                {review.rating ? `${review.rating}/5` : 'View details'}
              </strong>
            </button>
          ))}
        </div>
        <Drawer
          open={Boolean(selectedReview)}
          title={selectedReview?.cycleName ?? 'Performance review'}
          description="Your review status and recorded feedback."
          onClose={() => setSelectedReview(null)}
          footer={
            selectedReview?.status === 'SELF_REVIEW' ? (
              <AppButton
                loading={pendingId === selectedReview.id}
                disabled={!selfSummary.trim()}
                onClick={() => void submitReview()}
              >
                Submit self-review
              </AppButton>
            ) : undefined
          }
        >
          {selectedReview ? (
            <div className="employee-detail-stack">
              <StatusBadge status={selectedReview.status} />
              <dl className="employee-detail-list">
                <div>
                  <dt>Due date</dt>
                  <dd>{new Date(selectedReview.dueDate).toLocaleDateString()}</dd>
                </div>
                <div>
                  <dt>Rating</dt>
                  <dd>{selectedReview.rating ? `${selectedReview.rating}/5` : 'Not recorded'}</dd>
                </div>
                <div>
                  <dt>Employee feedback</dt>
                  <dd>{selectedReview.selfSummary || 'Not submitted'}</dd>
                </div>
                <div>
                  <dt>Manager feedback</dt>
                  <dd>{selectedReview.managerSummary || 'Not recorded'}</dd>
                </div>
              </dl>
              {selectedReview.status === 'SELF_REVIEW' ? (
                <FormField label="Your self-review" required>
                  <Textarea
                    value={selfSummary}
                    maxLength={3000}
                    onChange={(event) => setSelfSummary(event.target.value)}
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}
        </Drawer>
      </section>
    );

  if (mode === 'learning')
    return (
      <section className="page-surface employee-growth-page">
        <PageHeader
          eyebrow="Personal development"
          title="Learning"
          description="Continue enrolled learning and discover published courses available to you."
        />
        <FeedbackSurface message={message} tone={tone} />
        <div className="ui-stat-grid employee-growth-stats">
          <StatCard label="Enrolled" value={enrollments.length} note="Your courses" icon={<GraduationCap />} />
          <StatCard
            label="In progress"
            value={enrollments.filter((item) => item.progress > 0 && item.progress < 100).length}
            note="Started courses"
            tone="info"
          />
          <StatCard
            label="Completed"
            value={enrollments.filter((item) => item.progress === 100).length}
            note="Finished courses"
            tone="success"
          />
          <StatCard label="Overall progress" value={`${learningAverage}%`} note="Average enrollment progress" />
        </div>
        <div className="employee-course-grid">
          {courses.map((course) => {
            const enrollment = course.enrollments[0];
            return (
              <article key={course.id}>
                <span>
                  <GraduationCap size={19} />
                </span>
                <div>
                  <StatusBadge status={enrollment?.status ?? 'AVAILABLE'} />
                  <h3>{course.title}</h3>
                  <p>{course.description}</p>
                  <small>{course.durationMinutes} minutes</small>
                  <ProgressDisplay value={enrollment?.progress ?? 0} label="Course progress" />
                </div>
                {enrollment ? (
                  <AppButton
                    variant="secondary"
                    onClick={() => {
                      setSelectedCourse(course);
                      setProgress(enrollment.progress);
                    }}
                  >
                    View course
                  </AppButton>
                ) : (
                  <AppButton loading={pendingId === course.id} onClick={() => void enroll(course.id)}>
                    Enroll
                  </AppButton>
                )}
              </article>
            );
          })}
          {!courses.length ? (
            <EmptyState title="No published courses" description="Published courses will appear here." />
          ) : null}
        </div>
        <Drawer
          open={Boolean(selectedCourse)}
          title={selectedCourse?.title ?? 'Course'}
          description="Your personal enrollment and completion progress."
          onClose={() => setSelectedCourse(null)}
          footer={
            selectedCourse?.enrollments[0] ? (
              <AppButton loading={pendingId === selectedCourse.enrollments[0].id} onClick={() => void updateCourse()}>
                Save progress
              </AppButton>
            ) : undefined
          }
        >
          {selectedCourse ? (
            <div className="employee-detail-stack">
              <p>{selectedCourse.description}</p>
              <StatusBadge status={selectedCourse.enrollments[0]?.status ?? 'AVAILABLE'} />
              <FormField label="Progress" helper="Record the completed percentage for this enrollment.">
                <Input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress}
                  onChange={(event) => setProgress(Number(event.target.value))}
                />
              </FormField>
              <ProgressDisplay value={progress} label="Selected progress" />
            </div>
          ) : null}
        </Drawer>
      </section>
    );

  return (
    <section className="page-surface employee-growth-page">
      <PageHeader
        eyebrow="Personal objectives"
        title="Goals"
        description="Create personal objectives, track assigned goals and deliberately update completed progress."
        action={
          <AppButton
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" /> New goal
          </AppButton>
        }
      />
      <FeedbackSurface message={message} tone={tone} />
      <div className="ui-stat-grid employee-growth-stats">
        <StatCard
          label="Active goals"
          value={activeGoals.length}
          note="Still in progress"
          icon={<Target />}
          tone="info"
        />
        <StatCard
          label="Completed"
          value={completeGoals.length}
          note="Finished objectives"
          icon={<Award />}
          tone="success"
        />
        <StatCard label="Overall progress" value={`${goalAverage}%`} note="Average across your goals" />
      </div>
      <SectionHeader title="Active goals" description="Personal and assigned objectives still in progress." />
      <div className="employee-goal-list">
        {activeGoals.map((goal) => {
          const due = dueStatus(goal.targetDate, goal.status === 'COMPLETED');
          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => {
                setSelectedGoal(goal);
                setProgress(goal.progress);
              }}
            >
              <span>
                <Target size={18} />
              </span>
              <div>
                <b>{goal.title}</b>
                <p>{goal.description}</p>
                <ProgressDisplay value={goal.progress} label="Progress" />
              </div>
              <div>
                <StatusBadge status={goal.source === 'PERSONAL' ? 'Personal' : 'Assigned'} tone="neutral" />
                <StatusBadge status={goal.status} />
                <StatusBadge status={due.label} tone={due.tone} />
              </div>
            </button>
          );
        })}
        {!activeGoals.length ? (
          <EmptyState
            title="No active goals"
            description="Create a personal goal or return when an assigned objective is available."
            action={
              <AppButton
                onClick={() => {
                  setCreateError('');
                  setCreateOpen(true);
                }}
              >
                Create a goal
              </AppButton>
            }
          />
        ) : null}
      </div>
      {completeGoals.length ? (
        <>
          <SectionHeader title="Completed goals" description="Objectives that reached 100% progress." />
          <div className="employee-goal-list">
            {completeGoals.map((goal) => (
              <button
                key={goal.id}
                type="button"
                onClick={() => {
                  setSelectedGoal(goal);
                  setProgress(goal.progress);
                }}
              >
                <span>
                  <Award size={18} />
                </span>
                <div>
                  <b>{goal.title}</b>
                  <p>{goal.description}</p>
                  <ProgressDisplay value={goal.progress} label="Progress" />
                </div>
                <div>
                  <StatusBadge status={goal.source === 'PERSONAL' ? 'Personal' : 'Assigned'} tone="neutral" />
                  <StatusBadge status={goal.status} />
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <Modal
        open={createOpen}
        title="Create a personal goal"
        description="This objective belongs only to your authenticated employee profile."
        onClose={() => !creatingGoal && setCreateOpen(false)}
        closeOnEscape={!creatingGoal}
        footer={
          <div className="ui-form-actions">
            <AppButton variant="secondary" type="button" disabled={creatingGoal} onClick={() => setCreateOpen(false)}>
              Cancel
            </AppButton>
            <AppButton type="submit" form="create-personal-goal" loading={creatingGoal} loadingLabel="Creating…">
              Create goal
            </AppButton>
          </div>
        }
      >
        <form id="create-personal-goal" className="ui-form-stack" onSubmit={(event) => void createGoal(event)}>
          <FeedbackSurface message={createError} tone="error" />
          <FormField label="Goal title" htmlFor="personal-goal-title" required>
            <Input id="personal-goal-title" name="title" maxLength={160} required autoFocus />
          </FormField>
          <FormField label="Description" htmlFor="personal-goal-description" required>
            <Textarea id="personal-goal-description" name="description" maxLength={1500} rows={4} required />
          </FormField>
          <FormField
            label="Success criteria / target"
            htmlFor="personal-goal-success"
            helper="Describe the measurable outcome that will mean this goal is complete."
            required
          >
            <Textarea id="personal-goal-success" name="successCriteria" maxLength={1500} rows={3} required />
          </FormField>
          <FormField label="Due date" htmlFor="personal-goal-date" required>
            <Input
              id="personal-goal-date"
              name="targetDate"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              required
            />
          </FormField>
        </form>
      </Modal>
      <Drawer
        open={Boolean(selectedGoal)}
        title={selectedGoal?.title ?? 'Goal details'}
        description="Review the objective and update only your permitted progress value."
        onClose={() => setSelectedGoal(null)}
        footer={
          selectedGoal ? (
            <AppButton loading={pendingId === selectedGoal.id} onClick={() => void updateGoal()}>
              Save progress
            </AppButton>
          ) : undefined
        }
      >
        {selectedGoal ? (
          <div className="employee-detail-stack">
            <StatusBadge status={selectedGoal.status} />
            <StatusBadge
              status={selectedGoal.source === 'PERSONAL' ? 'Personal goal' : 'Assigned goal'}
              tone="neutral"
            />
            <p>{selectedGoal.description}</p>
            {selectedGoal.successCriteria ? (
              <div className="employee-goal-criteria">
                <b>Success criteria</b>
                <p>{selectedGoal.successCriteria}</p>
              </div>
            ) : null}
            <p>
              <CalendarDays size={16} /> Due {new Date(selectedGoal.targetDate).toLocaleDateString()}
            </p>
            <FormField label="Progress" helper="Choose the completed percentage, then save deliberately.">
              <Input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(event) => setProgress(Number(event.target.value))}
              />
            </FormField>
            <ProgressDisplay value={progress} label="Selected progress" />
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
