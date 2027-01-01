'use client';

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { EmployeePayrollPage } from '../employee/employee-payroll';
import { AppButton, ErrorState, FeedbackSurface, LoadingState, PageHeader, StatCard, Tabs } from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';
import { CreateRunForm } from './create-run-form';
import { money, plural, runTotals } from './format';
import { needsAction } from './rules';
import { RunDrawer } from './run-drawer';
import { RunTable } from './run-table';
import type { PayrollRole, PayrollRun } from './types';
import { usePayrollRuns } from './use-payroll-runs';
import './payroll.css';

type Filter = 'ALL' | 'ACTION' | 'APPROVED' | 'PAID';

function Runs({ role }: { role: PayrollRole }) {
  const data = usePayrollRuns(role);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const selected = data.runs.find((run) => run.id === openId) ?? null;

  const counts = useMemo(
    () => ({
      ALL: data.runs.length,
      ACTION: data.runs.filter((run) => needsAction(role, run)).length,
      APPROVED: data.runs.filter((run) => run.status === 'APPROVED').length,
      PAID: data.runs.filter((run) => run.status === 'PAID').length,
    }),
    [data.runs, role],
  );
  const visible = data.runs.filter((run) => {
    if (filter === 'ACTION') return needsAction(role, run);
    if (filter === 'ALL') return true;
    return run.status === filter;
  });
  const latestPaid = data.runs.find((run) => run.status === 'PAID');

  async function advance(run: PayrollRun, status: string) {
    setBusy(true);
    setMessage('');
    try {
      await data.advance(run, status);
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'Unable to update this run');
    } finally {
      setBusy(false);
    }
  }

  if (data.loading && !data.runs.length) return <LoadingState title="Loading payroll runs" />;
  if (data.error && !data.runs.length)
    return (
      <ErrorState
        title="Payroll could not be loaded"
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface payroll-page">
      <PageHeader
        eyebrow={role === 'HR' ? 'India payroll' : 'Payroll approval'}
        title="Payroll & Compensation"
        description={
          role === 'HR'
            ? 'Prepare runs, validate them, and mark them paid after an executive approves. Open a run to see who is in it.'
            : 'Approve payroll runs from totals. Individual pay is never shown to executives.'
        }
        action={
          role === 'HR' ? (
            <AppButton onClick={() => setCreating(true)}>
              <Plus size={16} /> New run
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={data.error} tone="error" />
      <div className="ui-stat-grid">
        <StatCard
          label="Needs action"
          value={counts.ACTION}
          note={role === 'HR' ? 'Runs you can move forward' : 'Runs waiting for approval'}
          tone={counts.ACTION ? 'warning' : 'neutral'}
        />
        <StatCard label="Total runs" value={counts.ALL} note={plural(counts.PAID, 'run') + ' paid'} />
        <StatCard
          label="Latest paid run"
          value={latestPaid ? money(runTotals(latestPaid).net, latestPaid.currency) : '—'}
          note="Net pay"
          tone="success"
        />
      </div>
      <Tabs
        label="Payroll run filter"
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'ALL', label: 'All runs', count: counts.ALL },
          { value: 'ACTION', label: 'Needs action', count: counts.ACTION },
          { value: 'APPROVED', label: 'Approved', count: counts.APPROVED },
          { value: 'PAID', label: 'Paid', count: counts.PAID },
        ]}
      />
      <RunTable
        runs={visible}
        role={role}
        emptyTitle={filter === 'ALL' ? 'No payroll runs yet' : 'No runs in this view'}
        onOpen={(run) => {
          setMessage('');
          setOpenId(run.id);
        }}
      />
      <RunDrawer
        run={selected}
        role={role}
        busy={busy}
        message={message}
        onClose={() => setOpenId(null)}
        onAdvance={advance}
      />
      {role === 'HR' && (
        <CreateRunForm
          open={creating}
          people={data.people}
          onClose={() => setCreating(false)}
          onCreate={data.create}
          onPreview={data.preview}
        />
      )}
    </section>
  );
}

export function PayrollPage({ role }: { role: RoleName }) {
  if (role === 'Employee') return <EmployeePayrollPage />;
  return <Runs role={role} />;
}
