'use client';

import { DataTable, EmptyState, ProgressDisplay, StatusBadge } from '../../ui-foundation';
import { progressOf, shortDate, type Plan } from './types';

export function PlansTable({ plans, label, onOpen }: { plans: Plan[]; label: string; onOpen: (plan: Plan) => void }) {
  return (
    <DataTable
      label={`${label} plans`}
      empty={
        plans.length ? undefined : (
          <EmptyState
            title={`No ${label.toLowerCase()} plans yet`}
            description="Create one from an active template."
            compact
          />
        )
      }
    >
      <table>
        <thead>
          <tr>
            <th>Employee</th>
            <th>Playbook</th>
            <th>Target date</th>
            <th>Progress</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((plan) => {
            const progress = progressOf(plan);
            return (
              <tr
                key={plan.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => onOpen(plan)}
                onKeyDown={(event) => event.key === 'Enter' && onOpen(plan)}
              >
                <td>
                  <strong>
                    {plan.employee.firstName} {plan.employee.lastName}
                  </strong>
                  <small>{plan.employee.jobTitle}</small>
                </td>
                <td>{plan.template?.name ?? 'Custom plan'}</td>
                <td>{shortDate(plan.targetDate)}</td>
                <td className="lifecycle-progress-cell">
                  <ProgressDisplay value={progress.percent} label={`${progress.done} of ${progress.total} tasks`} />
                </td>
                <td>
                  <StatusBadge status={plan.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </DataTable>
  );
}
