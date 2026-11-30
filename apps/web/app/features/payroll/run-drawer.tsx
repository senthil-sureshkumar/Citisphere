'use client';

import { useMemo, useState } from 'react';
import {
  AppButton,
  Drawer,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  SearchField,
  StatCard,
  StatusBadge,
  Timeline,
} from '../../ui-foundation';
import { dateTime, money, peopleCount, periodLabel, runTotals, shortDate } from './format';
import { nextStep } from './rules';
import type { PayrollRole, PayrollRun } from './types';
import { useRunDetail } from './use-payroll-runs';

const PAGE = 25;

function RunPeople({ run }: { run: PayrollRun }) {
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return run.items.filter((item) =>
      term
        ? `${item.employee?.firstName ?? ''} ${item.employee?.lastName ?? ''} ${item.employee?.employeeNumber ?? ''}`
            .toLowerCase()
            .includes(term)
        : true,
    );
  }, [run.items, query]);
  return (
    <section className="payroll-people" aria-label="People in this run">
      <header>
        <h3>People in this run ({run.items.length})</h3>
        {run.items.length > 6 && (
          <SearchField
            placeholder="Search name or ID"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
      </header>
      <div className="payroll-people-list">
        {rows.slice(0, shown).map((item) => (
          <article key={item.id}>
            <div>
              <strong>
                {item.employee ? `${item.employee.firstName} ${item.employee.lastName}` : 'Employee record unavailable'}
              </strong>
              <small>
                {[item.employee?.employeeNumber, item.employee?.jobTitle].filter(Boolean).join(' · ') || '—'}
              </small>
            </div>
            <div className="num">
              <strong>{money(item.netPay, run.currency)}</strong>
              <small>
                Gross {money(Number(item.basePay) + Number(item.allowances), run.currency)} · Deductions{' '}
                {money(item.deductions, run.currency)}
              </small>
            </div>
            {item.status && <StatusBadge status={item.status} />}
          </article>
        ))}
        {!rows.length && <p className="payroll-muted">No one matches that search.</p>}
      </div>
      {rows.length > shown && (
        <AppButton variant="secondary" onClick={() => setShown(shown + PAGE)}>
          Show more ({rows.length - shown} left)
        </AppButton>
      )}
    </section>
  );
}

export function RunDrawer({
  run,
  role,
  busy,
  message,
  onClose,
  onAdvance,
}: {
  run: PayrollRun | null;
  role: PayrollRole;
  busy: boolean;
  message: string;
  onClose: () => void;
  onAdvance: (run: PayrollRun, status: string) => void;
}) {
  const detail = useRunDetail(run?.id ?? null, role === 'HR');
  const step = run ? nextStep(role, run.status) : null;
  const totals = run ? runTotals(run) : null;
  const people = run ? (run._count?.items ?? run.items.length) : 0;
  const events = run
    ? [
        {
          id: 'prepared',
          title: 'Prepared',
          description: `By ${run.preparedBy?.name ?? 'HR'}`,
          time: dateTime(run.createdAt),
        },
        ...(run.approvedAt
          ? [
              {
                id: 'approved',
                title: 'Approved',
                description: `By ${run.approvedBy?.name ?? 'an executive'}`,
                time: dateTime(run.approvedAt),
              },
            ]
          : []),
        ...(run.paidAt ? [{ id: 'paid', title: 'Marked as paid', time: dateTime(run.paidAt) }] : []),
      ]
    : [];
  return (
    <Drawer
      open={Boolean(run)}
      title={run ? periodLabel(run) : 'Payroll run'}
      description={run ? `Pay date ${shortDate(run.payDate)} · ${peopleCount(people)}` : undefined}
      onClose={onClose}
      footer={
        run && step ? (
          <AppButton loading={busy} loadingLabel="Updating…" onClick={() => onAdvance(run, step.status)}>
            {step.label}
          </AppButton>
        ) : undefined
      }
    >
      {run && totals && (
        <div className="payroll-drawer">
          <StatusBadge status={run.status} />
          <FeedbackSurface message={message} tone="error" />
          <div className="ui-stat-grid">
            <StatCard label="Gross" value={money(totals.gross, run.currency)} />
            <StatCard label="Deductions" value={money(totals.deductions, run.currency)} tone="warning" />
            <StatCard label="Net pay" value={money(totals.net, run.currency)} tone="success" />
          </div>
          <Timeline items={events} />
          {role === 'Executive' ? (
            <p className="payroll-muted">
              You see run totals only. Individual pay stays with HR and each employee, so you can approve without seeing
              anyone&apos;s salary.
            </p>
          ) : detail.loading ? (
            <LoadingState title="Loading people in this run" compact />
          ) : detail.error ? (
            <ErrorState title="People could not be loaded" description={detail.error} compact />
          ) : detail.run ? (
            <RunPeople run={detail.run} />
          ) : null}
        </div>
      )}
    </Drawer>
  );
}
