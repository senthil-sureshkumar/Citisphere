'use client';

import { useState } from 'react';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  FeedbackSurface,
  ProgressDisplay,
  StatusBadge,
  formatStatus,
} from '../../ui-foundation';
import '../shared/record-form.css';
import { shortDate } from '../shared/format';
import type { Goal } from './types';

function GoalDrawer({
  goal,
  onClose,
  onSave,
}: {
  goal: Goal | null;
  onClose: () => void;
  onSave: (goalId: string, progress: number) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return (
    <Drawer
      open={Boolean(goal)}
      title={goal?.title ?? 'Goal'}
      description={
        goal ? `${goal.employee.firstName} ${goal.employee.lastName} · due ${shortDate(goal.targetDate)}` : undefined
      }
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      {goal && (
        <div className="review-drawer">
          <StatusBadge status={goal.status} />
          <p>{goal.description}</p>
          {goal.successCriteria && (
            <p>
              <b>Success criteria:</b> {goal.successCriteria}
            </p>
          )}
          <FeedbackSurface message={error} tone="error" />
          <form
            className="person-form"
            onSubmit={async (event) => {
              event.preventDefault();
              setPending(true);
              setError('');
              try {
                await onSave(goal.id, Number(new FormData(event.currentTarget).get('progress')));
                onClose();
              } catch (failure) {
                setError(failure instanceof Error ? failure.message : 'Unable to update goal');
              } finally {
                setPending(false);
              }
            }}
          >
            <label>
              Progress (%)
              <input name="progress" type="number" min="0" max="100" defaultValue={goal.progress} required />
            </label>
            <footer>
              <AppButton type="submit" loading={pending} loadingLabel="Saving…">
                Update progress
              </AppButton>
            </footer>
          </form>
        </div>
      )}
    </Drawer>
  );
}

export function GoalsPanel({
  goals,
  onSave,
}: {
  goals: Goal[];
  onSave: (goalId: string, progress: number) => Promise<void>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const statuses = [...new Set(goals.map((goal) => goal.status))];
  const rows = goals.filter((goal) => !status || goal.status === status);
  const open = goals.find((goal) => goal.id === openId) ?? null;
  return (
    <>
      <div className="performance-filter">
        <select aria-label="Filter goals by status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        label="Employee goals"
        empty={
          rows.length ? undefined : (
            <EmptyState title="No employee goals" description="Create a goal to track progress." compact />
          )
        }
      >
        <table>
          <thead>
            <tr>
              <th>Goal</th>
              <th>Employee</th>
              <th>Due</th>
              <th>Progress</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((goal) => (
              <tr
                key={goal.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => setOpenId(goal.id)}
                onKeyDown={(event) => event.key === 'Enter' && setOpenId(goal.id)}
              >
                <td>
                  <strong>{goal.title}</strong>
                </td>
                <td>
                  {goal.employee.firstName} {goal.employee.lastName}
                  <small>{goal.employee.jobTitle}</small>
                </td>
                <td>{shortDate(goal.targetDate)}</td>
                <td className="performance-progress">
                  <ProgressDisplay value={goal.progress} label={`${goal.progress}%`} />
                </td>
                <td>
                  <StatusBadge status={goal.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>
      <GoalDrawer goal={open} onClose={() => setOpenId(null)} onSave={onSave} />
    </>
  );
}
