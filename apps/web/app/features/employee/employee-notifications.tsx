'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, ChevronRight, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  AppButton,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  PageHeader,
  StatusBadge,
  Tabs,
} from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

type Row = {
  id: string;
  title: string;
  body: string;
  href?: string | null;
  status: string;
  readAt?: string | null;
  createdAt: string;
};
type Filter = 'ALL' | 'UNREAD' | 'PEOPLE' | 'SECURITY' | 'ACTION';

function category(item: Row): Exclude<Filter, 'ALL' | 'UNREAD'> {
  const value = `${item.title} ${item.body}`.toLowerCase();
  if (/security|password|sign-in|device|access/.test(value)) return 'SECURITY';
  if (/employee|leave|review|people|learning/.test(value)) return 'PEOPLE';
  return 'ACTION';
}
function destination(item: Row) {
  const key = item.href?.split('/').filter(Boolean).at(-1);
  return key
    ? (
        {
          leave: 'Leave',
          attendance: 'Attendance',
          people: 'My Profile',
          requests: 'Requests & Activity',
          policies: 'Requests & Activity',
        } as Record<string, string | undefined>
      )[key]
    : undefined;
}

export function EmployeeNotificationsPage({ onOpen }: { onOpen?: (route: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('success');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await apiGet<Row[]>('/notifications'));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);
  async function read(item: Row) {
    if (item.status === 'READ') return true;
    setPending(item.id);
    try {
      await apiRequest(`/notifications/${item.id}/read`, { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((row) => (row.id === item.id ? { ...row, status: 'READ', readAt: new Date().toISOString() } : row)),
      );
      return true;
    } catch (readError) {
      setMessage(readError instanceof Error ? readError.message : 'Unable to update notification');
      setMessageTone('error');
      return false;
    } finally {
      setPending(null);
    }
  }
  async function open(item: Row) {
    if (!(await read(item))) return;
    const route = destination(item);
    if (route) onOpen?.(route);
  }
  async function readAll() {
    setPending('all');
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((row) => ({ ...row, status: 'READ', readAt: row.readAt ?? new Date().toISOString() })),
      );
      setMessage('All notifications marked as read.');
      setMessageTone('success');
    } catch (readError) {
      setMessage(readError instanceof Error ? readError.message : 'Unable to update notifications');
      setMessageTone('error');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <LoadingState title="Loading notifications" />;
  if (error)
    return (
      <section className="page-surface">
        <ErrorState
          title="Notifications could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  const unread = rows.filter((item) => item.status !== 'READ').length;
  const visible = rows.filter(
    (item) => filter === 'ALL' || (filter === 'UNREAD' ? item.status !== 'READ' : category(item) === filter),
  );
  const filters: Filter[] = ['ALL', 'UNREAD', 'PEOPLE', 'SECURITY', 'ACTION'];
  return (
    <section className="page-surface employee-notifications-page">
      <PageHeader
        eyebrow="Personal inbox"
        title="Notifications"
        description="Updates addressed to your account, with real workflow links where available."
        action={
          <AppButton variant="secondary" disabled={!unread} loading={pending === 'all'} onClick={() => void readAll()}>
            <CheckCircle2 size={16} /> Mark all read
          </AppButton>
        }
      />
      <FeedbackSurface message={message} tone={messageTone} />
      <Tabs
        label="Notification filters"
        value={filter}
        onChange={setFilter}
        tabs={filters.map((value) => ({
          value,
          label: value[0] + value.slice(1).toLowerCase(),
          count:
            value === 'ALL'
              ? rows.length
              : value === 'UNREAD'
                ? unread
                : rows.filter((item) => category(item) === value).length,
        }))}
      />
      <div className="employee-notification-list">
        {visible.map((item) => {
          const route = destination(item);
          return (
            <button
              key={item.id}
              type="button"
              className={item.status !== 'READ' ? 'unread' : ''}
              disabled={pending !== null || (item.status === 'READ' && !route)}
              onClick={() => void open(item)}
            >
              <span>{category(item) === 'SECURITY' ? <ShieldCheck size={18} /> : <Bell size={18} />}</span>
              <div>
                <b>{item.title}</b>
                <p>{item.body}</p>
                <small>{formatDateTime(item.createdAt)}</small>
              </div>
              <StatusBadge status={item.status} />
              {route ? <ChevronRight size={17} /> : null}
            </button>
          );
        })}
        {!visible.length ? <EmptyState title="No matching notifications" description="You are up to date." /> : null}
      </div>
    </section>
  );
}
