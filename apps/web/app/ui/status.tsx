'use client';

import { classes } from './classes';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const STATUS_TONES: Record<string, StatusTone> = {
  ACTIVE: 'success',
  APPROVED: 'success',
  COMPLETED: 'success',
  CLOSED: 'success',
  PAID: 'success',
  RESOLVED: 'success',
  SENT: 'success',
  VERIFIED: 'success',
  DRAFT: 'warning',
  PENDING: 'warning',
  MEDIUM: 'warning',
  WARNING: 'warning',
  AT_RISK: 'warning',
  VALIDATING: 'warning',
  REJECTED: 'danger',
  ERROR: 'danger',
  FAILED: 'danger',
  HIGH: 'danger',
  URGENT: 'danger',
  OPEN: 'info',
  IN_PROGRESS: 'info',
  READY: 'info',
  SUBMITTED: 'info',
  PREBOARDING: 'info',
  ARCHIVED: 'neutral',
  INACTIVE: 'neutral',
  UNKNOWN: 'neutral',
};

export function formatStatus(value: string) {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

export function statusTone(value: string): StatusTone {
  return STATUS_TONES[value.trim().toUpperCase()] ?? 'neutral';
}

export function StatusBadge({ status, tone }: { status: string; tone?: StatusTone }) {
  const resolvedTone = tone ?? statusTone(status);
  return (
    <span className={classes('ui-status-badge', `is-${resolvedTone}`)}>
      <i aria-hidden="true" />
      {formatStatus(status)}
    </span>
  );
}
