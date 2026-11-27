'use client';

import { apiRequest } from '../api';
import { useAction } from './forms';
import { Button } from './ui';

/** Enrol yourself on a published course. */
export function EnrollButton({
  courseId,
  title,
  onEnrolled,
}: {
  courseId: string;
  title: string;
  onEnrolled: () => void;
}) {
  const action = useAction();
  async function enroll() {
    const ok = await action.run(
      () => apiRequest('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId }) }),
      'Enrolled.',
    );
    if (ok) onEnrolled();
  }
  return (
    <>
      <Button variant="secondary" disabled={action.saving} onClick={() => void enroll()}>
        {action.saving ? 'Enrolling…' : 'Enrol'}
        <span className="cl-sr-only"> on {title}</span>
      </Button>
      {action.error ? (
        <p className="cl-form-error" role="alert">
          {action.error}
        </p>
      ) : null}
    </>
  );
}
