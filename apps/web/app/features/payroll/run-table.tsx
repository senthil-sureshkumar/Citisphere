'use client';

import { ChevronRight } from 'lucide-react';
import { AppButton, DataTable, EmptyState, StatusBadge } from '../../ui-foundation';
import { money, peopleCount, periodLabel, runTotals, shortDate } from './format';
import { needsAction, waitingOn } from './rules';
import type { PayrollRole, PayrollRun } from './types';

export function RunTable({
  runs,
  role,
  onOpen,
  emptyTitle,
}: {
  runs: PayrollRun[];
  role: PayrollRole;
  onOpen: (run: PayrollRun) => void;
  emptyTitle: string;
}) {
  return (
    <DataTable
      label="Payroll runs"
      className="payroll-run-table"
      empty={
        runs.length ? undefined : (
          <EmptyState title={emptyTitle} description="Runs appear here as soon as HR prepares them." compact />
        )
      }
    >
      <table>
        <thead>
          <tr>
            <th>Pay period</th>
            <th>Pay date</th>
            <th>People</th>
            <th className="num">Gross</th>
            <th className="num">Deductions</th>
            <th className="num">Net pay</th>
            <th>Status</th>
            <th aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => {
            const totals = runTotals(run);
            const people = run._count?.items ?? run.items.length;
            return (
              <tr key={run.id} className="is-clickable" onClick={() => onOpen(run)}>
                <td>
                  <strong>{periodLabel(run)}</strong>
                  <small>{waitingOn(run.status, role)}</small>
                </td>
                <td>{shortDate(run.payDate)}</td>
                <td>{peopleCount(people)}</td>
                <td className="num">{money(totals.gross, run.currency)}</td>
                <td className="num">{money(totals.deductions, run.currency)}</td>
                <td className="num">
                  <strong>{money(totals.net, run.currency)}</strong>
                </td>
                <td>
                  <StatusBadge status={run.status} />
                </td>
                <td>
                  <AppButton
                    variant={needsAction(role, run) ? 'primary' : 'ghost'}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(run);
                    }}
                    aria-label={`Open payroll run ${periodLabel(run)}`}
                  >
                    {needsAction(role, run) ? 'Review' : 'View'}
                    <ChevronRight size={15} />
                  </AppButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </DataTable>
  );
}
