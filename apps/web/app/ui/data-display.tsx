'use client';

import { type ReactNode } from 'react';
import { classes } from './classes';
import { StatusBadge } from './status';
import { SectionHeader } from './page-layout';
import { LoadingState } from './feedback';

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

export function initials(name: string) {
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
