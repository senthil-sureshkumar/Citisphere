import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import { type Goal, type Review, type Course } from './model';

export function useGrowth() {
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

  return {
    goals,
    setGoals,
    reviews,
    setReviews,
    courses,
    setCourses,
    selectedGoal,
    setSelectedGoal,
    selectedReview,
    setSelectedReview,
    selectedCourse,
    setSelectedCourse,
    progress,
    setProgress,
    selfSummary,
    setSelfSummary,
    message,
    setMessage,
    tone,
    setTone,
    loading,
    setLoading,
    pendingId,
    setPendingId,
    loadError,
    setLoadError,
    createOpen,
    setCreateOpen,
    creatingGoal,
    setCreatingGoal,
    createError,
    setCreateError,
    load,
    activeGoals,
    completeGoals,
    goalAverage,
    enrollments,
    learningAverage,
    sortedReviews,
    updateGoal,
    createGoal,
    submitReview,
    enroll,
    updateCourse,
  };
}

export type UseGrowthState = ReturnType<typeof useGrowth>;
