'use client';

import { formatDate } from '../shared/format';
import { Award } from 'lucide-react';
import {
  AppButton,
  Drawer,
  EmptyState,
  FeedbackSurface,
  FormField,
  PageHeader,
  StatusBadge,
  Textarea,
  Timeline,
} from '../../ui-foundation';
import type { UseGrowthState } from './use-growth';

export function PerformanceView({ g }: { g: UseGrowthState }) {
  const {
    selectedReview,
    setSelectedReview,
    selfSummary,
    setSelfSummary,
    message,
    tone,
    pendingId,
    sortedReviews,
    submitReview,
  } = g;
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
              ? `Completed ${formatDate(review.completedAt)}`
              : `Due ${formatDate(review.dueDate)}`,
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
              <small>Due {formatDate(review.dueDate)}</small>
            </div>
            <span className="employee-review-state">
              <StatusBadge status={review.status} />
            </span>
            <strong className="employee-review-rating">{review.rating ? `${review.rating}/5` : 'View details'}</strong>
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
                <dd>{formatDate(selectedReview.dueDate)}</dd>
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
}
