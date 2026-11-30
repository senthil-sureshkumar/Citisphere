'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { Drawer, FeedbackSurface, ProgressDisplay, formatStatus } from '../../ui-foundation';
import { progressOf, shortDate, type Plan } from './types';

export function PlanDrawer({
  plan,
  onClose,
  onToggle,
}: {
  plan: Plan | null;
  onClose: () => void;
  onToggle: (taskId: string, status: string) => Promise<void>;
}) {
  const [error, setError] = useState('');
  const progress = plan ? progressOf(plan) : null;
  return (
    <Drawer
      open={Boolean(plan)}
      title={plan ? `${plan.employee.firstName} ${plan.employee.lastName}` : 'Plan'}
      description={plan ? `${plan.template?.name ?? 'Custom plan'} · target ${shortDate(plan.targetDate)}` : undefined}
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      {plan && progress && (
        <div className="lifecycle-drawer">
          <ProgressDisplay value={progress.percent} label={`${progress.done} of ${progress.total} tasks complete`} />
          <FeedbackSurface message={error} tone="error" />
          <ul className="lifecycle-checklist">
            {plan.tasks.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  aria-pressed={task.status === 'COMPLETE'}
                  onClick={async () => {
                    setError('');
                    try {
                      await onToggle(task.id, task.status);
                    } catch (failure) {
                      setError(failure instanceof Error ? failure.message : 'Unable to update task');
                    }
                  }}
                >
                  <span className={task.status === 'COMPLETE' ? 'complete' : ''}>
                    {task.status === 'COMPLETE' && <Check size={14} />}
                  </span>
                  <div>
                    <b>{task.title}</b>
                    <small>Due {shortDate(task.dueAt)}</small>
                  </div>
                  <em>{formatStatus(task.status)}</em>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Drawer>
  );
}
