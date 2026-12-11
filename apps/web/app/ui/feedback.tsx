'use client';

import { AlertCircle, CheckCircle2, Info, LoaderCircle, Search } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { classes } from './classes';

export type StateProps = { title: string; description?: string; action?: ReactNode; compact?: boolean };

export function LoadingState({ title = 'Loading workspace data', description, compact = false }: Partial<StateProps>) {
  return (
    <div className={classes('ui-state', 'is-loading', compact && 'is-compact')} role="status" aria-live="polite">
      <LoaderCircle className="ui-spin" size={22} aria-hidden="true" />
      <b>{title}</b>
      {description && <span>{description}</span>}
    </div>
  );
}

export function EmptyState({ title, description, action, compact = false }: StateProps) {
  return (
    <div className={classes('ui-state', 'is-empty', compact && 'is-compact')}>
      <Search size={22} aria-hidden="true" />
      <b>{title}</b>
      {description && <span>{description}</span>}
      {action}
    </div>
  );
}

export function ErrorState({ title, description, action, compact = false }: StateProps) {
  return (
    <div className={classes('ui-state', 'is-error', compact && 'is-compact')} role="alert">
      <AlertCircle size={22} aria-hidden="true" />
      <b>{title}</b>
      {description && <span>{description}</span>}
      {action}
    </div>
  );
}

/**
 * A result message is rendered at the top of its page, but the button that triggered it is often far below.
 * When a message appears outside the visible area this scrolls it into view so the user always sees the outcome.
 */
export function useRevealWhenShown<T extends HTMLElement>(message?: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!message || !element) return;
    const { top, bottom } = element.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [message]);
  return ref;
}

export function FeedbackSurface({ message, tone = 'info' }: { message?: string; tone?: 'success' | 'error' | 'info' }) {
  const ref = useRevealWhenShown<HTMLDivElement>(message);
  if (!message) return null;
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  return (
    <div
      ref={ref}
      className={classes('ui-feedback', `is-${tone}`)}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <Icon size={17} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function Skeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={classes('ui-skeleton', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <i key={index} />
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}
