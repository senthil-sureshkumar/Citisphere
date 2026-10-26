'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, ReceiptText, WalletCards } from 'lucide-react';
import { apiGet } from './api';
import {
  AppButton,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from './ui-foundation';

type PayrollRun = {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  currency: string;
  status: string;
};
type Payslip = {
  id: string;
  basePay: string;
  allowances: string;
  deductions: string;
  hra: string;
  specialAllowance: string;
  bonus: string;
  lossOfPay: string;
  providentFund: string;
  esic: string;
  professionalTax: string;
  tds: string;
  netPay: string;
  status: string;
  run: PayrollRun;
};

function money(value: string | number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(
    Number(value),
  );
}

export function EmployeePayrollPage() {
  const [rows, setRows] = useState<Payslip[]>([]);
  const [selected, setSelected] = useState<Payslip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet<Payslip[]>('/payroll/me');
      setRows(result);
      setSelected((current) => (current ? (result.find((item) => item.id === current.id) ?? null) : null));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load payroll records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  function exportStatement(item: Payslip) {
    const gross = Number(item.basePay) + Number(item.allowances);
    const values = [
      ['CitiSphere payroll statement', ''],
      ['Period', `${item.run.periodStart.slice(0, 10)} to ${item.run.periodEnd.slice(0, 10)}`],
      ['Pay date', item.run.payDate.slice(0, 10)],
      ['Currency', item.run.currency],
      ['Gross', gross],
      ['Deductions', item.deductions],
      ['Net pay', item.netPay],
      ['Status', item.run.status],
    ];
    const csv = values
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `CitiSphere-payslip-${item.run.periodEnd.slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <LoadingState title="Loading your private payroll records" />;
  if (error)
    return (
      <section className="page-surface employee-payroll-page">
        <ErrorState
          title="Payroll could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  const latest = rows[0];
  const latestGross = latest ? Number(latest.basePay) + Number(latest.allowances) : 0;

  return (
    <section className="page-surface employee-payroll-page">
      <PageHeader
        eyebrow="Private compensation"
        title="Payroll"
        description="Review stored payroll calculations and download your personal statement. Payment and tax filing occur outside CitiSphere."
      />
      {latest ? (
        <>
          <div className="employee-payroll-hero">
            <div>
              <span>
                <WalletCards size={21} />
              </span>
              <div>
                <small>Latest net pay</small>
                <strong>{money(latest.netPay, latest.run.currency)}</strong>
                <p>
                  {new Date(latest.run.periodStart).toLocaleDateString()} –{' '}
                  {new Date(latest.run.periodEnd).toLocaleDateString()}
                </p>
              </div>
            </div>
            <StatusBadge status={latest.run.status} />
            <AppButton onClick={() => setSelected(latest)}>View breakdown</AppButton>
          </div>
          <div className="ui-stat-grid employee-payroll-stats">
            <StatCard label="Gross" value={money(latestGross, latest.run.currency)} note="Basic pay and allowances" />
            <StatCard
              label="Deductions"
              value={money(latest.deductions, latest.run.currency)}
              note="Recorded payroll deductions"
              tone="warning"
            />
            <StatCard
              label="Net"
              value={money(latest.netPay, latest.run.currency)}
              note={`Pay date ${new Date(latest.run.payDate).toLocaleDateString()}`}
              tone="success"
            />
          </div>
        </>
      ) : null}
      <DataTable
        label="Payroll history"
        empty={
          !rows.length ? (
            <EmptyState title="No payroll statements" description="Approved payroll records will appear here." />
          ) : undefined
        }
      >
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>Status</th>
                <th>Gross</th>
                <th>Deductions</th>
                <th>Net pay</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id}>
                  <td>
                    {new Date(item.run.periodStart).toLocaleDateString()} –{' '}
                    {new Date(item.run.periodEnd).toLocaleDateString()}
                  </td>
                  <td>
                    <StatusBadge status={item.run.status} />
                  </td>
                  <td>{money(Number(item.basePay) + Number(item.allowances), item.run.currency)}</td>
                  <td>{money(item.deductions, item.run.currency)}</td>
                  <td>
                    <strong>{money(item.netPay, item.run.currency)}</strong>
                  </td>
                  <td>
                    <AppButton variant="icon" aria-label="View payroll details" onClick={() => setSelected(item)}>
                      <ReceiptText size={16} />
                    </AppButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </DataTable>
      <Drawer
        open={Boolean(selected)}
        title="Payroll breakdown"
        description={
          selected
            ? `${new Date(selected.run.periodStart).toLocaleDateString()} – ${new Date(selected.run.periodEnd).toLocaleDateString()}`
            : undefined
        }
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <AppButton onClick={() => exportStatement(selected)}>
              <Download size={16} /> Download CSV statement
            </AppButton>
          ) : undefined
        }
      >
        {selected ? (
          <dl className="employee-payroll-breakdown">
            {[
              ['Basic pay', selected.basePay],
              ['House rent allowance', selected.hra],
              ['Special allowance', selected.specialAllowance],
              ['Bonus / incentive', selected.bonus],
              ['Loss of pay', selected.lossOfPay],
              ['Provident fund', selected.providentFund],
              ['ESIC', selected.esic],
              ['Professional tax', selected.professionalTax],
              ['TDS', selected.tds],
              ['Total deductions', selected.deductions],
              ['Net pay', selected.netPay],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{money(value, selected.run.currency)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Drawer>
    </section>
  );
}
