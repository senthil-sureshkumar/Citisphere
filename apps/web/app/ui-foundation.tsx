'use client';

import { AlertCircle, CheckCircle2, ChevronRight, Info, LoaderCircle, Search, X } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';

function classes(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const STATUS_TONES: Record<string, StatusTone> = {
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

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  meta,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={classes('ui-page-header', className)}>
      <div>
        {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
        {meta && <div className="ui-page-meta">{meta}</div>}
      </div>
      {action && <div className="ui-page-actions">{action}</div>}
    </header>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="ui-section-header">
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

type AppButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
  loading?: boolean;
  loadingLabel?: string;
};

export const AppButton = forwardRef<HTMLButtonElement, AppButtonProps>(function AppButton(
  { variant = 'primary', loading = false, loadingLabel = 'Working…', className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={classes('ui-button', `ui-button-${variant}`, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="ui-spin" size={16} aria-hidden="true" /> : null}
      {loading ? <span>{loadingLabel}</span> : children}
    </button>
  );
});

export function StatCard({
  label,
  value,
  note,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
  tone?: StatusTone;
}) {
  return (
    <article className={classes('ui-stat-card', Boolean(icon) && 'has-icon', `is-${tone}`)}>
      {icon && <span className="ui-stat-icon">{icon}</span>}
      <small>{label}</small>
      <strong>{value}</strong>
      {note && <p>{note}</p>}
    </article>
  );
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

type StateProps = { title: string; description?: string; action?: ReactNode; compact?: boolean };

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

export function FeedbackSurface({ message, tone = 'info' }: { message?: string; tone?: 'success' | 'error' | 'info' }) {
  if (!message) return null;
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  return (
    <div
      className={classes('ui-feedback', `is-${tone}`)}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <Icon size={17} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export type TabOption<T extends string = string> = { value: T; label: string; count?: number };

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: Array<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          className={tab.value === value ? 'active' : ''}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {typeof tab.count === 'number' && <span>{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={classes('ui-input', className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...props },
  ref,
) {
  return <select ref={ref} className={classes('ui-select', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={classes('ui-textarea', className)} {...props} />;
});

export function FormField({
  label,
  htmlFor,
  helper,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  helper?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={classes('ui-form-field', error && 'has-error', className)} htmlFor={htmlFor}>
      <span>
        {label} {required && <em aria-hidden="true">*</em>}
      </span>
      {children}
      {error ? <small role="alert">{error}</small> : helper ? <small>{helper}</small> : null}
    </label>
  );
}

export function SearchField({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={classes('ui-search-field', className)}>
      <Search size={17} aria-hidden="true" />
      <span className="sr-only">{props['aria-label'] ?? 'Search'}</span>
      <Input type="search" {...props} />
    </label>
  );
}

export function FilterBar({ children, result }: { children: ReactNode; result?: ReactNode }) {
  return (
    <div className="ui-filter-bar">
      <div>{children}</div>
      {result && <span className="ui-filter-result">{result}</span>}
    </div>
  );
}

export function DataTable({
  label,
  children,
  loading,
  empty,
  error,
  className,
}: {
  label: string;
  children: ReactNode;
  loading?: boolean;
  empty?: ReactNode;
  error?: ReactNode;
  className?: string;
}) {
  return (
    <div className={classes('ui-data-table', className)} role="region" aria-label={label} tabIndex={0}>
      {loading ? <LoadingState title={`Loading ${label.toLowerCase()}`} compact /> : error || empty || children}
    </div>
  );
}

function useOverlay(open: boolean, onClose: () => void, closeOnEscape: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    panel
      ?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && closeOnEscape) onClose();
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', keydown);
    document.body.classList.add('ui-overlay-open');
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.classList.remove('ui-overlay-open');
      previous?.focus();
    };
  }, [closeOnEscape, onClose, open]);
  return ref;
}

type OverlayProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  closeOnEscape?: boolean;
};

function OverlayPanel({
  kind,
  open,
  title,
  description,
  children,
  footer,
  onClose,
  closeOnEscape = true,
}: OverlayProps & { kind: 'modal' | 'drawer' }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useOverlay(open, onClose, closeOnEscape);
  if (!open) return null;
  return createPortal(
    <div
      className={classes('ui-overlay', `ui-${kind}-overlay`)}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        className={classes('ui-overlay-panel', `ui-${kind}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <header>
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <AppButton variant="icon" type="button" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={18} />
          </AppButton>
        </header>
        <div className="ui-overlay-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Modal(props: OverlayProps) {
  return <OverlayPanel kind="modal" {...props} />;
}

export function Drawer(props: OverlayProps) {
  return <OverlayPanel kind="drawer" {...props} />;
}

export function Timeline({
  items,
}: {
  items: Array<{ id: string; title: string; description?: string; time?: string; status?: string }>;
}) {
  return (
    <ol className="ui-timeline">
      {items.map((item) => (
        <li key={item.id}>
          <i aria-hidden="true" />
          <div>
            <b>{item.title}</b>
            {item.description && <p>{item.description}</p>}
            {item.time && <time>{item.time}</time>}
          </div>
          {item.status && <StatusBadge status={item.status} />}
        </li>
      ))}
    </ol>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function Avatar({
  name,
  src,
  size = 'medium',
}: {
  name: string;
  src?: string | null;
  size?: 'small' | 'medium' | 'large';
}) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={classes('ui-avatar', `is-${size}`)} src={src} alt={`${name} profile`} />
  ) : (
    <span className={classes('ui-avatar', `is-${size}`)} role="img" aria-label={`${name} initials`}>
      {initials(name)}
    </span>
  );
}

export function ProfileSummary({
  name,
  designation,
  department,
  team,
  status,
  imageUrl,
  metadata,
}: {
  name: string;
  designation?: string;
  department?: string;
  team?: string;
  status?: string;
  imageUrl?: string | null;
  metadata?: ReactNode;
}) {
  return (
    <div className="ui-profile-summary">
      <Avatar name={name} src={imageUrl} size="large" />
      <div>
        <h3>{name}</h3>
        {designation && <p>{designation}</p>}
        {(department || team) && <small>{[department, team].filter(Boolean).join(' · ')}</small>}
        {metadata && <div className="ui-profile-metadata">{metadata}</div>}
      </div>
      {status && <StatusBadge status={status} />}
    </div>
  );
}

export function ProgressDisplay({ value, label, detail }: { value: number; label: string; detail?: ReactNode }) {
  const normalized = Math.max(0, Math.min(100, value));
  const displayValue = Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(1).replace(/\.0$/, '');
  return (
    <div className="ui-progress">
      <div>
        <span>{label}</span>
        <b>{displayValue}%</b>
      </div>
      <i role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={normalized}>
        <span style={{ width: `${normalized}%` }} />
      </i>
      {detail && <small>{detail}</small>}
    </div>
  );
}

export function ActionPanel({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <aside className="ui-action-panel">
      {icon && <span>{icon}</span>}
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {action}
    </aside>
  );
}

export function ChartContainer({
  title,
  description,
  controls,
  summary,
  loading,
  empty,
  error,
  children,
}: {
  title: string;
  description?: string;
  controls?: ReactNode;
  summary?: ReactNode;
  loading?: boolean;
  empty?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ui-chart-container">
      <SectionHeader title={title} description={description} action={controls} />
      <div className="ui-chart-body">
        {loading ? <LoadingState title={`Loading ${title.toLowerCase()}`} compact /> : error || empty || children}
      </div>
      {summary && <div className="ui-chart-summary">{summary}</div>}
    </section>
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

export function ChevronAction({ children }: { children: ReactNode }) {
  return (
    <span className="ui-chevron-action">
      {children}
      <ChevronRight size={16} aria-hidden="true" />
    </span>
  );
}

export function Surface({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={classes('ui-surface', className)} {...props} />;
}
