'use client';

import { useState } from 'react';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  FeedbackSurface,
  StatusBadge,
  formatStatus,
} from '../../ui-foundation';
import '../shared/record-form.css';
import { shortDate } from '../shared/format';
import { NEXT_REVIEW_STATUS, type Review } from './types';

function ReviewDrawer({
  review,
  onClose,
  onAdvance,
}: {
  review: Review | null;
  onClose: () => void;
  onAdvance: (review: Review, data: Record<string, FormDataEntryValue>) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const next = review ? NEXT_REVIEW_STATUS[review.status] : null;
  return (
    <Drawer
      open={Boolean(review)}
      title={review?.cycleName ?? 'Review'}
      description={
        review ? `${review.employee.firstName} ${review.employee.lastName} · ${review.employee.jobTitle}` : undefined
      }
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      {review && (
        <div className="review-drawer">
          <p>
            <StatusBadge status={review.status} /> Due {shortDate(review.dueDate)}
            {review.completedAt && <> · Completed {shortDate(review.completedAt)}</>}
          </p>
          {review.rating ? (
            <p>
              <b>Rating {review.rating}/5</b>
            </p>
          ) : null}
          {review.selfSummary && (
            <p>
              <b>Employee feedback:</b> {review.selfSummary}
            </p>
          )}
          {review.managerSummary && (
            <p>
              <b>Manager/HR feedback:</b> {review.managerSummary}
            </p>
          )}
          <FeedbackSurface message={error} tone="error" />
          {next && (
            <form
              className="person-form"
              onSubmit={async (event) => {
                event.preventDefault();
                setPending(true);
                setError('');
                try {
                  await onAdvance(review, Object.fromEntries(new FormData(event.currentTarget)));
                  onClose();
                } catch (failure) {
                  setError(failure instanceof Error ? failure.message : 'Unable to advance review');
                } finally {
                  setPending(false);
                }
              }}
            >
              {review.status === 'MANAGER_REVIEW' && (
                <div className="person-form-grid">
                  <label className="full">
                    Manager/HR summary
                    <textarea name="summary" maxLength={3000} />
                  </label>
                  <label>
                    Rating (1–5)
                    <input name="rating" type="number" min="1" max="5" required />
                  </label>
                </div>
              )}
              <footer>
                <AppButton type="submit" loading={pending} loadingLabel="Saving…">
                  Advance to {formatStatus(next).toLowerCase()}
                </AppButton>
              </footer>
            </form>
          )}
        </div>
      )}
    </Drawer>
  );
}

export function ReviewsPanel({
  reviews,
  onAdvance,
}: {
  reviews: Review[];
  onAdvance: (review: Review, data: Record<string, FormDataEntryValue>) => Promise<void>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const rows = reviews.filter((review) => !status || review.status === status);
  const open = reviews.find((review) => review.id === openId) ?? null;
  return (
    <>
      <div className="performance-filter">
        <select
          aria-label="Filter reviews by status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">All statuses</option>
          {Object.keys(NEXT_REVIEW_STATUS).map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        label="Performance reviews"
        empty={
          rows.length ? undefined : (
            <EmptyState title="No performance reviews" description="Initiate a review to start a cycle." compact />
          )
        }
      >
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Cycle</th>
              <th>Due</th>
              <th>Rating</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((review) => (
              <tr
                key={review.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => setOpenId(review.id)}
                onKeyDown={(event) => event.key === 'Enter' && setOpenId(review.id)}
              >
                <td>
                  <strong>
                    {review.employee.firstName} {review.employee.lastName}
                  </strong>
                  <small>{review.employee.jobTitle}</small>
                </td>
                <td>{review.cycleName}</td>
                <td>{shortDate(review.dueDate)}</td>
                <td>{review.rating ? `${review.rating}/5` : '—'}</td>
                <td>
                  <StatusBadge status={review.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>
      <ReviewDrawer review={open} onClose={() => setOpenId(null)} onAdvance={onAdvance} />
    </>
  );
}
