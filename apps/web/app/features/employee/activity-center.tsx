'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, ChevronRight, Clock3, MessageSquare, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

import type { RoleName } from '../workspace/workspace-role';
import { formatDateTime } from '../shared/format';
type NotificationRow = {
  id: string;
  title: string;
  body: string;
  href?: string | null;
  status: string;
  readAt?: string | null;
  createdAt: string;
};

export function ActivityCenterPage({ role, onOpen }: { role: RoleName; onOpen?: (route: string) => void }) {
  type NotificationFilter = 'ALL' | 'UNREAD' | 'ACTION' | 'PEOPLE' | 'SECURITY';
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('ALL');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiGet<NotificationRow[]>('/notifications'));
      setLoadFailed(false);
      setMessage('');
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function read(id: string) {
    if (rows.some((item) => item.id === id && item.status === 'READ')) return true;
    setUpdating(id);
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((item) => (item.id === id ? { ...item, status: 'READ', readAt: new Date().toISOString() } : item)),
      );
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update notification');
      return false;
    } finally {
      setUpdating(null);
    }
  }
  async function readAll() {
    setUpdating('all');
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH', body: '{}' });
      setRows((current) =>
        current.map((item) => ({ ...item, status: 'READ', readAt: item.readAt ?? new Date().toISOString() })),
      );
      setMessage('All notifications marked as read.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update notifications');
    } finally {
      setUpdating(null);
    }
  }
  function category(item: NotificationRow): Exclude<NotificationFilter, 'ALL' | 'UNREAD'> {
    const text = `${item.title} ${item.body}`.toLowerCase();
    if (/security|password|sign-in|device|access/.test(text)) return 'SECURITY';
    if (/employee|people|leave|review|candidate|onboard/.test(text)) return 'PEOPLE';
    return 'ACTION';
  }
  function destination(item: NotificationRow) {
    const key = item.href?.split('/').filter(Boolean).at(-1);
    const routes: Record<string, string | undefined> = {
      expenses: role === 'Employee' ? 'My Expenses' : role === 'HR' ? 'Assets & Expenses' : undefined,
      leave: role === 'Employee' ? 'Leave' : role === 'HR' ? 'Attendance & Leave' : 'My Leave',
      people: role === 'HR' ? 'People' : 'My Profile',
      attendance: role === 'Employee' ? 'Attendance' : role === 'HR' ? 'Attendance & Leave' : 'My Attendance',
      lifecycle: role === 'HR' ? 'Onboarding' : undefined,
      policies: role === 'Employee' ? 'Policies' : role === 'HR' ? 'Policies & Compliance' : undefined,
      requests: role === 'Employee' ? 'Requests' : role === 'HR' ? 'Employee Relations' : 'My Requests',
    };
    return key ? routes[key] : undefined;
  }
  async function openNotification(item: NotificationRow) {
    if (!(await read(item.id))) return;
    const route = destination(item);
    if (route) onOpen?.(route);
  }
  const unread = rows.filter((item) => item.status !== 'READ').length;
  const actions = rows.filter((item) => category(item) === 'ACTION').length;
  const security = rows.filter((item) => category(item) === 'SECURITY').length;
  const visible = rows.filter(
    (item) => filter === 'ALL' || (filter === 'UNREAD' && item.status !== 'READ') || category(item) === filter,
  );
  const roleCopy =
    role === 'Employee'
      ? 'Personal updates about your work, requests, pay and account.'
      : role === 'HR'
        ? 'People Operations approvals, delivery issues and employee lifecycle activity.'
        : 'Workforce decisions, department signals and governance updates inside your scope.';
  return (
    <section className="page-surface connected-page live-notifications">
      <Heading
        eyebrow={`${role} activity center`}
        title="Activity center"
        copy={roleCopy}
        action={
          <button className="button small" disabled={!unread || updating !== null} onClick={() => void readAll()}>
            <CheckCircle2 size={16} />
            {updating === 'all' ? 'Updating…' : 'Mark all as read'}
          </button>
        }
      />
      <Notice text={message} />
      <div className="notification-summary">
        <article>
          <span className="blue">
            <Bell size={18} />
          </span>
          <small>Unread</small>
          <b>{unread}</b>
          <em>Needs attention</em>
        </article>
        <article>
          <span className="orange">
            <Clock3 size={18} />
          </span>
          <small>Actions</small>
          <b>{actions}</b>
          <em>Workflow updates</em>
        </article>
        <article>
          <span className="green">
            <ShieldCheck size={18} />
          </span>
          <small>Security</small>
          <b>{security}</b>
          <em>Account activity</em>
        </article>
      </div>
      <div className="notification-toolbar">
        <div className="notification-filters" aria-label="Notification filters">
          {(['ALL', 'UNREAD', 'ACTION', 'PEOPLE', 'SECURITY'] as NotificationFilter[]).map((item) => (
            <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>
              {item[0] + item.slice(1).toLowerCase()}{' '}
              <span>
                {item === 'ALL'
                  ? rows.length
                  : item === 'UNREAD'
                    ? unread
                    : rows.filter((row) => category(row) === item).length}
              </span>
            </button>
          ))}
        </div>
        <button className="notification-refresh" onClick={() => void load()}>
          <RotateCcw size={15} />
          Refresh
        </button>
      </div>
      {loading ? (
        <Loading />
      ) : loadFailed ? (
        <div className="connected-empty" role="alert">
          <Bell size={22} />
          <b>Activity could not be loaded</b>
          <span>Retry to restore notifications and related workflow links.</span>
          <button type="button" className="button small" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="notification-list detailed">
          {visible.map((item) => {
            const kind = category(item);
            const route = destination(item);
            const actionable = item.status !== 'READ' || Boolean(route);
            return (
              <button
                key={item.id}
                className={item.status !== 'READ' ? 'unread' : ''}
                onClick={() => void openNotification(item)}
                disabled={!actionable || updating !== null}
                title={!actionable ? 'No related workflow is attached to this completed notification' : undefined}
                aria-label={
                  route
                    ? `${item.title}. Open ${route}`
                    : item.status !== 'READ'
                      ? `${item.title}. Mark as read`
                      : `${item.title}. No related workflow attached`
                }
              >
                <span className={kind === 'SECURITY' ? 'orange' : kind === 'PEOPLE' ? 'green' : 'blue'}>
                  {kind === 'SECURITY' ? (
                    <ShieldCheck size={18} />
                  ) : kind === 'PEOPLE' ? (
                    <MessageSquare size={18} />
                  ) : (
                    <Bell size={18} />
                  )}
                </span>
                <div>
                  <div className="notification-title">
                    <b>{item.title}</b>
                    <em>{kind.toLowerCase()}</em>
                  </div>
                  <p>{item.body}</p>
                  <small>
                    {formatDateTime(item.createdAt)} · {item.status === 'READ' ? 'Read' : 'Unread'}
                  </small>
                </div>
                {item.status !== 'READ' && <i aria-label="Unread" />}
                {route && <ChevronRight size={17} />}
              </button>
            );
          })}
          {!visible.length && (
            <Empty label={filter === 'UNREAD' ? 'You are all caught up' : `No ${filter.toLowerCase()} notifications`} />
          )}
        </div>
      )}
    </section>
  );
}
