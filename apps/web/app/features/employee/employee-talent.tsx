'use client';

import { formatDate } from '../shared/format';
import { formatStatus } from '../../ui-foundation';
import { useCallback, useEffect, useState } from 'react';
import { Award, ChevronRight, GraduationCap, Target } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

type Goal = {
  id: string;
  title: string;
  description: string;
  progress: number;
  status: string;
  targetDate: string;
  employee: { firstName: string; lastName: string };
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
  employee: { firstName: string; lastName: string };
};
type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: string;
  enrollments: Array<{ id: string; progress: number; status: string }>;
};

export function EmployeeTalentPage({ view }: { view: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    const [g, r, c] = await Promise.all([
      apiGet<Goal[]>('/talent/goals'),
      apiGet<Review[]>('/talent/reviews'),
      apiGet<Course[]>('/talent/courses'),
    ]);
    setGoals(g);
    setReviews(r);
    setCourses(c);
    setLoadFailed(false);
    setMessage('');
  }, []);
  useEffect(() => {
    void load()
      .catch((error) => {
        setLoadFailed(true);
        setMessage(error instanceof Error ? error.message : 'Unable to load talent records');
      })
      .finally(() => setLoading(false));
  }, [load]);
  async function progress(id: string, value: number) {
    setPendingId(id);
    try {
      await apiRequest(`/talent/goals/${id}`, { method: 'PATCH', body: JSON.stringify({ progress: value }) });
      await load();
      setMessage('Goal progress updated.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update goal');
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
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to enroll');
    } finally {
      setPendingId(null);
    }
  }
  if (loading) return <Loading label="Loading goals, reviews and learning" />;
  const learning = view.includes('Learning');
  const performance = view.includes('Performance');
  if (loadFailed)
    return (
      <section className="page-surface connected-page">
        <Heading
          eyebrow="Live growth and performance"
          title={learning ? 'Learning' : performance ? 'Performance' : 'Goals'}
          copy="These records could not be loaded from your employee profile."
          action={
            <button
              type="button"
              className="button small"
              onClick={() => {
                setLoading(true);
                void load()
                  .catch((error) => {
                    setLoadFailed(true);
                    setMessage(error instanceof Error ? error.message : 'Unable to load talent records');
                  })
                  .finally(() => setLoading(false));
              }}
            >
              Try again
            </button>
          }
        />
        <Notice text={message} />
      </section>
    );
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Live growth and performance"
        title={learning ? 'Learning' : performance ? 'Performance' : 'Goals'}
        copy="Goals, review cycles and learning records connected to the production employee profile."
      />
      <Notice text={message} />
      {learning ? (
        <div className="live-card-grid">
          {courses.map((c) => {
            const enrolled = c.enrollments.length > 0;
            return (
              <article key={c.id}>
                <span>
                  <GraduationCap size={20} />
                </span>
                <small>
                  {c.durationMinutes} minutes · {formatStatus(c.status)}
                </small>
                <h3>{c.title}</h3>
                <p>{c.description}</p>
                <b>{c.enrollments[0]?.progress ?? 0}% complete</b>
                <button disabled={enrolled || pendingId !== null} onClick={() => void enroll(c.id)}>
                  {pendingId === c.id ? 'Enrolling…' : enrolled ? 'Enrolled' : 'Enroll'} <ChevronRight size={15} />
                </button>
              </article>
            );
          })}
        </div>
      ) : performance ? (
        <div className="live-card-grid">
          {reviews.map((r) => (
            <article key={r.id}>
              <span>
                <Award size={20} />
              </span>
              <small>{r.status}</small>
              <h3>{r.cycleName}</h3>
              <p>
                {r.employee.firstName} {r.employee.lastName}
              </p>
              <b>{r.rating ? `Rating ${r.rating}/5` : `Due ${formatDate(r.dueDate)}`}</b>
              {r.selfSummary && (
                <p>
                  <strong>Employee feedback:</strong> {r.selfSummary}
                </p>
              )}
              {r.managerSummary && (
                <p>
                  <strong>Manager feedback:</strong> {r.managerSummary}
                </p>
              )}
              {r.completedAt && <small>Completed {formatDate(r.completedAt)}</small>}
            </article>
          ))}
          {!reviews.length && <Empty label="No performance reviews available" />}
        </div>
      ) : (
        <div className="live-card-grid">
          {goals.map((g) => (
            <article key={g.id}>
              <span>
                <Target size={20} />
              </span>
              <small>{g.status}</small>
              <h3>{g.title}</h3>
              <p>{g.description}</p>
              <small>Due {formatDate(g.targetDate)}</small>
              <div className="live-progress">
                <i style={{ width: `${g.progress}%` }} />
              </div>
              <b>
                {g.progress}% · {g.employee.firstName} {g.employee.lastName}
              </b>
              <button
                disabled={g.progress >= 100 || pendingId !== null}
                onClick={() => void progress(g.id, Math.min(100, g.progress + 10))}
              >
                {pendingId === g.id ? 'Updating…' : g.progress >= 100 ? 'Goal complete' : 'Add 10% progress'}{' '}
                <ChevronRight size={15} />
              </button>
            </article>
          ))}
          {!goals.length && <Empty label="No goals available" />}
        </div>
      )}
    </section>
  );
}
