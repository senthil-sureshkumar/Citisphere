'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { apiGet } from '../api';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';

/** One request and its state. `data` stays null until it arrives; a failure is kept so the page can say so. */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(() => {
    // A refresh keeps what is on screen until the new answer arrives, so a save does not blank the page or lose its message.
    setError('');
    apiGet<T>(path)
      .then((value) => {
        setData(value);
        setLoaded(true);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [path]);
  useEffect(reload, [reload]);
  /** `loaded` is true once an answer arrived, even when that answer is null (for example no record today). */
  return { data, error, loaded, reload };
}

type SectionProps = { title: string; id: string; action?: ReactNode; children: ReactNode; first?: boolean };

/** A titled card. `action` sits beside the heading (for example a link to the classic view that edits the data). */
export function Section({ title, id, action, children, first }: SectionProps) {
  return (
    <section className={`cl-panel${first ? '' : ' cl-section'}`} aria-labelledby={id}>
      <div className="cl-section-head">
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type ResourceProps<T> = {
  state: { data: T | null; error: string; reload: () => void };
  /** What failed, for the error message: "Your goals". */
  name: string;
  children: (data: T) => ReactNode;
};

/** Shows loading, then either the failure (with a retry) or the content. Never an empty table for a failed load. */
export function Resource<T>({ state, name, children }: ResourceProps<T>) {
  if (state.error)
    return <ErrorPanel embedded title={`${name} could not be loaded`} message={state.error} onRetry={state.reload} />;
  if (state.data === null) return <LoadingPanel embedded label={`Loading ${name.toLowerCase()}`} />;
  return <>{children(state.data)}</>;
}

export type Column<T> = { header: string; cell: (row: T) => ReactNode; rowHeader?: boolean };

type DataTableProps<T> = {
  caption: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  emptyTitle: string;
  emptyText: string;
};

/** A real table with a caption and header cells, scrollable sideways on narrow screens and reachable by keyboard. */
export function DataTable<T>({ caption, rows, columns, rowKey, emptyTitle, emptyText }: DataTableProps<T>) {
  if (rows.length === 0) return <EmptyPanel title={emptyTitle}>{emptyText}</EmptyPanel>;
  return (
    <div className="cl-table-wrap" role="region" aria-label={`${caption} table`} tabIndex={0}>
      <table className="cl-table">
        <caption className="cl-sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th key={`${index}-${column.header}`} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column, index) =>
                column.rowHeader ? (
                  <th key={`${index}-${column.header}`} scope="row">
                    {column.cell(row)}
                  </th>
                ) : (
                  <td key={`${index}-${column.header}`}>{column.cell(row)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Label and value pairs. A missing value says "Not recorded" instead of leaving a blank. */
export function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="cl-facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value === null || value === undefined || value === '' ? 'Not recorded' : value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const shortDate = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : 'Not recorded';

export const clock = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Not recorded';

/** "MANAGER_REVIEW" -> "Manager review". */
export const humanize = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ');

const goodStatuses = new Set([
  'ACTIVE',
  'APPROVED',
  'COMPLETE',
  'COMPLETED',
  'PUBLISHED',
  'OPEN',
  'READY',
  'FULFILLED',
  'PAID',
  'RESOLVED',
]);
const badStatuses = new Set(['REJECTED', 'TERMINATED', 'FAILED', 'AT_RISK']);
const infoStatuses = new Set([
  'PENDING',
  'SUBMITTED',
  'IN_PROGRESS',
  'MANAGER_REVIEW',
  'SELF_REVIEW',
  'ENROLLED',
  'VALIDATED',
]);

/** A status as text in a badge. Colour only supports the word; it never carries the meaning alone. */
export function StatusBadge({ status }: { status: string }) {
  const tone = goodStatuses.has(status)
    ? 'is-ok'
    : badStatuses.has(status)
      ? 'is-bad'
      : infoStatuses.has(status)
        ? 'is-info'
        : '';
  return <span className={`cl-badge ${tone}`}>{humanize(status)}</span>;
}

export const money = (value: string | number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value));
