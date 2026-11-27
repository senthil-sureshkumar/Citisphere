import type { ReactNode } from 'react';
import { Skeleton } from './skeleton';

/** `embedded` drops the card, for a state shown inside a panel that already is one. */
const surface = (embedded?: boolean) => (embedded ? 'cl-state' : 'cl-panel cl-state');

export function LoadingPanel({ label = 'Loading', embedded }: { label?: string; embedded?: boolean }) {
  return (
    <div className={surface(embedded)} role="status" aria-live="polite">
      {label}…{embedded ? null : <Skeleton lines={3} />}
    </div>
  );
}

export function ErrorPanel({
  title,
  message,
  onRetry,
  embedded,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  embedded?: boolean;
}) {
  return (
    <div className={`${surface(embedded)} is-error`} role="alert">
      <strong>{title}</strong>
      <p>{message}</p>
      {onRetry ? (
        <button className="cl-button is-secondary" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyPanel({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="cl-state">
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
    </div>
  );
}
