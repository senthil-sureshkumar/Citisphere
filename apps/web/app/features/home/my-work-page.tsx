'use client';

import { formatDate } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Clock3, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiGet } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';
import { type RoleName } from '../workspace/workspace-role';

type WorkItem = {
  id: string;
  type: string;
  title: string;
  detail: string;
  status: string;
  priority: string;
  dueAt?: string | null;
  createdAt: string;
  route: string;
  action: string;
};

export function MyWorkPage({ role, onOpen }: { role: RoleName; onOpen?: (route: string) => void }) {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('ALL');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiGet<{ items: WorkItem[] }>('/dashboard/work-items');
      setItems(result.items);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load your work queue');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const types = Array.from(new Set(items.map((item) => item.type)));
  const visible = filter === 'ALL' ? items : items.filter((item) => item.type === filter);
  const urgent = items.filter((item) => ['URGENT', 'HIGH'].includes(item.priority)).length;
  return (
    <section className="page-surface connected-page my-work-page">
      <Heading
        eyebrow="One accountable queue"
        title="My Work"
        copy={
          role === 'Employee'
            ? 'Follow your requests, assigned tasks and personal deadlines in one place.'
            : 'Review approvals, lifecycle tasks, employee requests and people decisions in priority order.'
        }
        action={
          <button className="notification-refresh" onClick={() => void load()}>
            <RotateCcw size={15} />
            Refresh
          </button>
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        <article>
          <span className="blue">
            <CheckCircle2 size={18} />
          </span>
          <small>Open work</small>
          <b>{items.length}</b>
          <em>Across connected workflows</em>
        </article>
        <article>
          <span className="orange">
            <Clock3 size={18} />
          </span>
          <small>Priority</small>
          <b>{urgent}</b>
          <em>High or overdue</em>
        </article>
        <article>
          <span className="green">
            <ShieldCheck size={18} />
          </span>
          <small>Scope</small>
          <b>{role}</b>
          <em>Permission-aware</em>
        </article>
      </div>
      <div className="work-queue-toolbar" aria-label="Work queue filters">
        <button className={filter === 'ALL' ? 'active' : ''} onClick={() => setFilter('ALL')}>
          All <span>{items.length}</span>
        </button>
        {types.map((type) => (
          <button key={type} className={filter === type ? 'active' : ''} onClick={() => setFilter(type)}>
            {type.toLowerCase().replaceAll('_', ' ')} <span>{items.filter((item) => item.type === type).length}</span>
          </button>
        ))}
      </div>
      {loading ? (
        <Loading />
      ) : (
        <div className="work-queue-list">
          {visible.map((item) => (
            <article key={item.id} className={`priority-${item.priority.toLowerCase()}`}>
              <span className="work-type">{item.type.slice(0, 2)}</span>
              <div>
                <div>
                  <b>{item.title}</b>
                  <em>{item.priority}</em>
                </div>
                <p>{item.detail}</p>
                <small>
                  {item.dueAt ? `Due ${formatDate(item.dueAt)}` : `Added ${formatDate(item.createdAt)}`} ·{' '}
                  {item.status.replaceAll('_', ' ')}
                </small>
              </div>
              <button onClick={() => onOpen?.(item.route)}>
                {item.action}
                <ChevronRight size={15} />
              </button>
            </article>
          ))}
          {!visible.length && <Empty label="No work items in this view" />}
        </div>
      )}
    </section>
  );
}
