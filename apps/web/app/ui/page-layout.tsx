'use client';

import { ChevronRight } from 'lucide-react';
import { type HTMLAttributes, type ReactNode } from 'react';
import { classes } from './classes';
import { StatusTone } from './status';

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

export function Surface({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={classes('ui-surface', className)} {...props} />;
}

export function ChevronAction({ children }: { children: ReactNode }) {
  return (
    <span className="ui-chevron-action">
      {children}
      <ChevronRight size={16} aria-hidden="true" />
    </span>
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
