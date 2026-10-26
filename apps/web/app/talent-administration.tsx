'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, BookOpenCheck, GraduationCap, Target, UsersRound } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';
import { AppButton, ErrorState } from './ui-foundation';

type Person = {
  id: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  status: string;
};

type Goal = {
  id: string;
  title: string;
  description: string;
  successCriteria?: string | null;
  progress: number;
  status: string;
  targetDate: string;
  employee: Pick<Person, 'id' | 'firstName' | 'lastName' | 'jobTitle'>;
};

type ReviewStatus = 'NOT_STARTED' | 'SELF_REVIEW' | 'MANAGER_REVIEW' | 'COMPLETE';
type Review = {
  id: string;
  cycleName: string;
  status: ReviewStatus;
  dueDate: string;
  selfSummary?: string | null;
  managerSummary?: string | null;
  rating?: number | null;
  completedAt?: string | null;
  employee: Pick<Person, 'id' | 'firstName' | 'lastName' | 'jobTitle'>;
};

type Enrollment = { id: string; progress: number; status: string; completedAt?: string | null };
type CourseStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: CourseStatus;
  enrollments: Enrollment[];
};

const nextReviewStatus: Record<ReviewStatus, ReviewStatus | null> = {
  NOT_STARTED: 'SELF_REVIEW',
  SELF_REVIEW: 'MANAGER_REVIEW',
  MANAGER_REVIEW: 'COMPLETE',
  COMPLETE: null,
};

function EmployeeOptions({ people }: { people: Person[] }) {
  return (
    <>
      <option value="" disabled>
        Select employee
      </option>
      {people
        .filter((person) => person.status === 'ACTIVE')
        .map((person) => (
          <option key={person.id} value={person.id}>
            {person.firstName} {person.lastName} · {person.jobTitle}
          </option>
        ))}
    </>
  );
}

export function TalentAdministrationPage({ view }: { view: 'Performance' | 'Learning' }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      if (view === 'Performance') {
        const [employeeRows, goalRows, reviewRows] = await Promise.all([
          apiGet<Person[]>('/people'),
          apiGet<Goal[]>('/talent/goals'),
          apiGet<Review[]>('/talent/reviews'),
        ]);
        setPeople(employeeRows);
        setGoals(goalRows);
        setReviews(reviewRows);
      } else {
        const [employeeRows, courseRows] = await Promise.all([
          apiGet<Person[]>('/people'),
          apiGet<Course[]>('/talent/courses'),
        ]);
        setPeople(employeeRows);
        setCourses(courseRows);
      }
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : `Unable to load ${view.toLowerCase()} administration`);
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(request: () => Promise<unknown>, success: string, form?: HTMLFormElement) {
    try {
      await request();
      setMessage(success);
      form?.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save this talent record');
    }
  }

  function createReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    void submit(
      () =>
        apiRequest('/talent/reviews', {
          method: 'POST',
          body: JSON.stringify({ employeeId: data.employeeId, cycleName: data.cycleName, dueDate: data.dueDate }),
        }),
      'Performance review initiated.',
      form,
    );
  }

  function createGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    void submit(
      () => apiRequest('/talent/goals', { method: 'POST', body: JSON.stringify(data) }),
      'Employee goal created.',
      form,
    );
  }

  function updateGoal(event: React.FormEvent<HTMLFormElement>, goalId: string) {
    event.preventDefault();
    const progress = Number(new FormData(event.currentTarget).get('progress'));
    void submit(
      () => apiRequest(`/talent/goals/${goalId}`, { method: 'PATCH', body: JSON.stringify({ progress }) }),
      'Goal progress updated.',
    );
  }

  function advanceReview(event: React.FormEvent<HTMLFormElement>, review: Review) {
    event.preventDefault();
    const status = nextReviewStatus[review.status];
    if (!status) return;
    const data = new FormData(event.currentTarget);
    const summary = String(data.get('summary') ?? '').trim();
    const rating = Number(data.get('rating') || 0);
    void submit(
      () =>
        apiRequest(`/talent/reviews/${review.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            ...(summary ? { summary } : {}),
            ...(status === 'COMPLETE' ? { rating } : {}),
          }),
        }),
      `Review advanced to ${status.toLowerCase().replaceAll('_', ' ')}.`,
    );
  }

  function createCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    void submit(
      () =>
        apiRequest('/talent/courses', {
          method: 'POST',
          body: JSON.stringify({ ...data, durationMinutes: Number(data.durationMinutes) }),
        }),
      'Course created.',
      form,
    );
  }

  function updateCourse(event: React.FormEvent<HTMLFormElement>, courseId: string) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void submit(
      () =>
        apiRequest(`/talent/courses/${courseId}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...data, durationMinutes: Number(data.durationMinutes) }),
        }),
      'Course updated.',
    );
  }

  function enrollEmployee(event: React.FormEvent<HTMLFormElement>, courseId: string) {
    event.preventDefault();
    const employeeId = String(new FormData(event.currentTarget).get('employeeId') ?? '');
    void submit(
      () => apiRequest('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId, employeeId }) }),
      'Employee enrollment recorded.',
    );
  }

  if (loading) return <Loading label={`Loading ${view.toLowerCase()} administration`} />;
  if (loadFailed)
    return (
      <ErrorState
        title={`${view} administration could not be loaded`}
        description={message}
        action={<AppButton onClick={() => void load()}>Try again</AppButton>}
      />
    );

  if (view === 'Learning') {
    return (
      <section className="page-surface connected-page talent-administration-page">
        <Heading
          eyebrow="Learning administration"
          title="Courses and enrollment"
          copy="Create and maintain the real course catalog, then enroll employees without changing self-enrollment."
        />
        <Notice text={message} />
        <form className="live-form live-form-grid" onSubmit={createCourse}>
          <label>
            Course title
            <input name="title" required />
          </label>
          <label>
            Duration in minutes
            <input name="durationMinutes" type="number" min="5" max="10000" required />
          </label>
          <label>
            Initial status
            <select name="status" defaultValue="PUBLISHED">
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <label className="wide-field">
            Description
            <textarea name="description" maxLength={2000} required />
          </label>
          <button className="button small">
            <GraduationCap size={16} /> Create course
          </button>
        </form>
        <div className="live-card-grid">
          {courses.map((course) => (
            <article key={course.id}>
              <span>
                <BookOpenCheck size={20} />
              </span>
              <small>{course.status}</small>
              <form className="live-form" onSubmit={(event) => updateCourse(event, course.id)}>
                <label>
                  Course title
                  <input name="title" defaultValue={course.title} required />
                </label>
                <label>
                  Description
                  <textarea name="description" defaultValue={course.description} maxLength={2000} required />
                </label>
                <label>
                  Duration in minutes
                  <input
                    name="durationMinutes"
                    type="number"
                    min="5"
                    max="10000"
                    defaultValue={course.durationMinutes}
                    required
                  />
                </label>
                <label>
                  Status
                  <select name="status" defaultValue={course.status}>
                    <option value="DRAFT">Draft</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </label>
                <button type="submit">Save course</button>
              </form>
              <form className="inline-enrollment" onSubmit={(event) => enrollEmployee(event, course.id)}>
                <select name="employeeId" required defaultValue="">
                  <EmployeeOptions people={people} />
                </select>
                <button type="submit">
                  Enroll employee <UsersRound size={15} />
                </button>
              </form>
              {course.enrollments[0] && (
                <small>
                  Your enrollment: {course.enrollments[0].status} · {course.enrollments[0].progress}%
                </small>
              )}
            </article>
          ))}
        </div>
        {!courses.length && <Empty label="No courses available" />}
      </section>
    );
  }

  return (
    <section className="page-surface connected-page talent-administration-page">
      <Heading
        eyebrow="Performance administration"
        title="Goals and review cycles"
        copy="Initiate reviews, advance supported review stages and maintain employee goals using the governed workflow."
      />
      <Notice text={message} />
      <div className="live-form-grid">
        <form className="live-form" onSubmit={createReview}>
          <h3>Initiate performance review</h3>
          <label>
            Employee
            <select name="employeeId" required defaultValue="">
              <EmployeeOptions people={people} />
            </select>
          </label>
          <label>
            Cycle name
            <input name="cycleName" placeholder="2026 annual review" required />
          </label>
          <label>
            Due date
            <input name="dueDate" type="date" required />
          </label>
          <button className="button small">
            <Award size={16} /> Initiate review
          </button>
        </form>
        <form className="live-form" onSubmit={createGoal}>
          <h3>Create employee goal</h3>
          <label>
            Employee
            <select name="employeeId" required defaultValue="">
              <EmployeeOptions people={people} />
            </select>
          </label>
          <label>
            Goal title
            <input name="title" maxLength={160} required />
          </label>
          <label>
            Target date
            <input name="targetDate" type="date" required />
          </label>
          <label>
            Description
            <textarea name="description" maxLength={1500} required />
          </label>
          <label>
            Success criteria / target
            <textarea name="successCriteria" maxLength={1500} required />
          </label>
          <button className="button small">
            <Target size={16} /> Create goal
          </button>
        </form>
      </div>
      <Heading
        eyebrow="Review history"
        title="Employee reviews"
        copy="Current and completed reviews in due-date order."
      />
      <div className="live-card-grid">
        {reviews.map((review) => {
          const nextStatus = nextReviewStatus[review.status];
          return (
            <article key={review.id}>
              <span>
                <Award size={20} />
              </span>
              <small>{review.status.replaceAll('_', ' ')}</small>
              <h3>{review.cycleName}</h3>
              <p>
                {review.employee.firstName} {review.employee.lastName} · {review.employee.jobTitle}
              </p>
              <b>Due {new Date(review.dueDate).toLocaleDateString()}</b>
              {review.selfSummary && <p>Employee feedback: {review.selfSummary}</p>}
              {review.managerSummary && <p>Manager/HR feedback: {review.managerSummary}</p>}
              {review.rating && <b>Rating {review.rating}/5</b>}
              {review.completedAt && <small>Completed {new Date(review.completedAt).toLocaleDateString()}</small>}
              {nextStatus && (
                <form className="live-form" onSubmit={(event) => advanceReview(event, review)}>
                  {review.status === 'MANAGER_REVIEW' && (
                    <>
                      <label>
                        Manager/HR summary
                        <textarea name="summary" maxLength={3000} />
                      </label>
                      <label>
                        Rating
                        <input name="rating" type="number" min="1" max="5" required />
                      </label>
                    </>
                  )}
                  <button type="submit">Advance to {nextStatus.toLowerCase().replaceAll('_', ' ')}</button>
                </form>
              )}
            </article>
          );
        })}
      </div>
      {!reviews.length && <Empty label="No performance reviews available" />}
      <Heading
        eyebrow="Goal administration"
        title="Employee goals"
        copy="Update progress using the supported goal API."
      />
      <div className="live-card-grid">
        {goals.map((goal) => (
          <article key={goal.id}>
            <span>
              <Target size={20} />
            </span>
            <small>{goal.status}</small>
            <h3>{goal.title}</h3>
            <p>{goal.description}</p>
            {goal.successCriteria && <p>Success criteria: {goal.successCriteria}</p>}
            <b>
              {goal.employee.firstName} {goal.employee.lastName} · {goal.progress}%
            </b>
            <small>Due {new Date(goal.targetDate).toLocaleDateString()}</small>
            <form className="inline-enrollment" onSubmit={(event) => updateGoal(event, goal.id)}>
              <input name="progress" type="number" min="0" max="100" defaultValue={goal.progress} required />
              <button type="submit">Update progress</button>
            </form>
          </article>
        ))}
      </div>
      {!goals.length && <Empty label="No employee goals available" />}
    </section>
  );
}
