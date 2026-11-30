'use client';

import { useState } from 'react';
import { UsersRound } from 'lucide-react';
import { AppButton, Drawer, FeedbackSurface } from '../../ui-foundation';
import '../shared/record-form.css';
import { CourseFields } from './course-form-fields';
import type { Course, Person } from './types';

type Fields = Record<string, FormDataEntryValue>;

export function CourseDrawer({
  course,
  people,
  onClose,
  onSave,
  onEnroll,
}: {
  course: Course | null;
  people: Person[];
  onClose: () => void;
  onSave: (courseId: string, data: Fields) => Promise<void>;
  onEnroll: (courseId: string, employeeId: string) => Promise<void>;
}) {
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<'save' | 'enroll' | null>(null);

  async function run(kind: 'save' | 'enroll', action: () => Promise<void>, success: string) {
    setPending(kind);
    setFeedback(null);
    try {
      await action();
      setFeedback({ tone: 'success', text: success });
    } catch (failure) {
      setFeedback({ tone: 'error', text: failure instanceof Error ? failure.message : 'Unable to save' });
    } finally {
      setPending(null);
    }
  }
  return (
    <Drawer
      open={Boolean(course)}
      title={course?.title ?? 'Course'}
      description={course ? `${course.durationMinutes} minutes` : undefined}
      onClose={() => {
        setFeedback(null);
        onClose();
      }}
    >
      {course && (
        <div className="learning-drawer">
          <FeedbackSurface message={feedback?.text} tone={feedback?.tone} />
          <form
            key={course.id}
            className="person-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = Object.fromEntries(new FormData(event.currentTarget));
              void run('save', () => onSave(course.id, data), 'Course updated.');
            }}
          >
            <header>
              <h3>Course details</h3>
            </header>
            <div className="person-form-grid">
              <CourseFields course={course} />
            </div>
            <footer>
              <AppButton type="submit" loading={pending === 'save'} loadingLabel="Saving…">
                Save course
              </AppButton>
            </footer>
          </form>
          <form
            className="person-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const employeeId = String(new FormData(form).get('employeeId') ?? '');
              void run(
                'enroll',
                async () => {
                  await onEnroll(course.id, employeeId);
                  form.reset();
                },
                'Employee enrollment recorded.',
              );
            }}
          >
            <header>
              <h3>Enroll an employee</h3>
            </header>
            <label>
              Employee
              <select name="employeeId" required defaultValue="">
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
              </select>
            </label>
            <footer>
              <AppButton type="submit" variant="secondary" loading={pending === 'enroll'} loadingLabel="Enrolling…">
                <UsersRound size={15} /> Enroll employee
              </AppButton>
            </footer>
          </form>
        </div>
      )}
    </Drawer>
  );
}
