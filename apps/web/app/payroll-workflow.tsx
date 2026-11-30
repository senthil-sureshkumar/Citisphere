'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Download, FileText, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

import type { RoleName } from './workspace-role';
type Person = { id: string; employeeNumber: string; firstName: string; lastName: string; status: string };
type PayrollLine = {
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
  employee?: { firstName: string; lastName: string };
};
type PayrollRun = {
  id: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  currency: string;
  status: string;
  items: PayrollLine[];
  totals?: { gross: number; deductions: number; net: number };
  _count?: { items: number };
};
type Payslip = PayrollLine & { status: string; run: PayrollRun };

type DeductionPreview = {
  grossPay: number;
  providentFund: number;
  esic: number;
  tds: number;
  estimatedNetPay: number;
  incomeTax: { annualGross: number; taxableIncome: number; annualTax: number };
  notes: string[];
};

export function PayrollPage({ role }: { role: RoleName }) {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [preview, setPreview] = useState<DeductionPreview | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (role === 'Employee') setPayslips(await apiGet<Payslip[]>('/payroll/me'));
      else {
        // Only HR prepares runs and needs the directory; an Executive approves from the run totals.
        const [r, p] = await Promise.all([
          apiGet<PayrollRun[]>('/payroll/runs'),
          role === 'HR' ? apiGet<Person[]>('/people') : Promise.resolve([] as Person[]),
        ]);
        setRuns(r);
        setPeople(p);
      }
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load payroll records');
    } finally {
      setLoading(false);
    }
  }, [role]);
  useEffect(() => {
    void load();
  }, [load]);
  function downloadPayslip(item: Payslip) {
    const rows = [
      ['CitiSphere payroll statement', ''],
      [
        'Pay period',
        `${new Date(item.run.periodStart).toLocaleDateString()} - ${new Date(item.run.periodEnd).toLocaleDateString()}`,
      ],
      ['Pay date', new Date(item.run.payDate).toLocaleDateString()],
      ['Currency', item.run.currency],
      ['Basic pay', item.basePay],
      ['House rent allowance', item.hra],
      ['Special allowance', item.specialAllowance],
      ['Bonus / incentive', item.bonus],
      ['Gross earnings', String(Number(item.basePay) + Number(item.allowances))],
      ['Loss of pay', item.lossOfPay],
      ['Provident fund', item.providentFund],
      ['ESIC', item.esic],
      ['Professional tax', item.professionalTax],
      ['TDS', item.tds],
      ['Total deductions', item.deductions],
      ['Net pay', item.netPay],
      ['Status', item.run.status],
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `CitiSphere-payslip-${item.run.periodEnd.slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  async function previewDeductions(form: HTMLFormElement | null) {
    if (!form) return;
    const data = Object.fromEntries(new FormData(form));
    const amount = (key: string) => Number(data[key] || 0);
    if (!amount('basePay')) {
      setMessage('Enter basic pay to preview deductions.');
      return;
    }
    setPending('preview');
    try {
      setPreview(
        await apiRequest<DeductionPreview>('/payroll/estimate', {
          method: 'POST',
          body: JSON.stringify({
            basePay: amount('basePay'),
            hra: amount('hra'),
            specialAllowance: amount('specialAllowance'),
            bonus: amount('bonus'),
            lossOfPay: amount('lossOfPay'),
          }),
        }),
      );
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to preview deductions');
    } finally {
      setPending(null);
    }
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const amount = (key: string) => Number(data[key] || 0);
    setPending('create');
    try {
      await apiRequest('/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          payDate: data.payDate,
          currency: 'INR',
          items: [
            {
              employeeId: data.employeeId,
              basePay: amount('basePay'),
              hra: amount('hra'),
              specialAllowance: amount('specialAllowance'),
              bonus: amount('bonus'),
              lossOfPay: amount('lossOfPay'),
              professionalTax: amount('professionalTax'),
              tds: data.tds === '' || data.tds === undefined ? undefined : amount('tds'),
            },
          ],
        }),
      });
      setMessage(
        'Indian payroll preview created. PF, eligible ESIC and an income-tax estimate were calculated by the server; review them before approval.',
      );
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create payroll run');
    } finally {
      setPending(null);
    }
  }
  async function advance(run: PayrollRun) {
    const order = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
    const status = order[order.indexOf(run.status) + 1];
    if (!status) return;
    setPending(run.id);
    try {
      await apiRequest(`/payroll/runs/${run.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(`Payroll advanced to ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to advance payroll');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading label="Loading payroll records" />;
  if (loadFailed)
    return (
      <section className="page-surface connected-page india-payroll">
        <Heading
          eyebrow={role === 'Employee' ? 'Private compensation' : 'India payroll workspace'}
          title={role === 'Employee' ? 'Pay & benefits' : 'Payroll & compensation'}
          copy="Payroll records could not be loaded from the authorized scope."
          action={
            <button
              type="button"
              className="button small"
              onClick={() => {
                setMessage('');
                void load();
              }}
            >
              Try again
            </button>
          }
        />
        <Notice text={message} />
      </section>
    );
  if (role === 'Employee')
    return (
      <section className="page-surface connected-page india-payroll">
        <Heading
          eyebrow="Private compensation"
          title="Pay & benefits"
          copy="Review approved Indian payroll earnings, statutory deductions and net pay in one private statement."
        />
        <Notice text={message} />
        <div className="live-card-grid payroll-cards">
          {payslips.map((item) => {
            const gross = Number(item.basePay) + Number(item.allowances);
            return (
              <article key={item.id}>
                <span>
                  <FileText size={20} />
                </span>
                <small>
                  {item.run.status} · paid {new Date(item.run.payDate).toLocaleDateString()}
                </small>
                <h3>
                  {item.run.currency} {Number(item.netPay).toLocaleString('en-IN')}
                </h3>
                <div className="payroll-breakdown">
                  <b>
                    Gross <em>₹{gross.toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    Basic <em>₹{Number(item.basePay).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    HRA <em>₹{Number(item.hra).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    Other earnings{' '}
                    <em>₹{(Number(item.specialAllowance) + Number(item.bonus)).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    EPF + ESIC <em>₹{(Number(item.providentFund) + Number(item.esic)).toLocaleString('en-IN')}</em>
                  </b>
                  <b>
                    PT + TDS <em>₹{(Number(item.professionalTax) + Number(item.tds)).toLocaleString('en-IN')}</em>
                  </b>
                </div>
                <p>
                  {new Date(item.run.periodStart).toLocaleDateString()} –{' '}
                  {new Date(item.run.periodEnd).toLocaleDateString()}
                </p>
                <button onClick={() => downloadPayslip(item)}>
                  <Download size={15} />
                  Download statement
                </button>
              </article>
            );
          })}
        </div>
        {!payslips.length && <Empty label="No approved payslips yet" />}
      </section>
    );
  return (
    <section className="page-surface connected-page india-payroll">
      <Heading
        eyebrow="India payroll workspace"
        title="Payroll & compensation"
        copy="Prepare itemized earnings, statutory estimates and role-separated approvals with an auditable run history."
      />
      <Notice text={message} />
      <div className="payroll-readiness">
        <article>
          <ShieldCheck size={18} />
          <div>
            <b>Statutory-aware preview</b>
            <span>EPF is estimated from eligible basic pay and ESIC from eligible gross pay.</span>
          </div>
        </article>
        <article>
          <CheckCircle2 size={18} />
          <div>
            <b>Four-step control</b>
            <span>HR prepares and validates; an Executive approves before payment.</span>
          </div>
        </article>
      </div>
      {role === 'HR' && (
        <details className="ui-disclosure operation-create-disclosure">
          <summary>
            <span>
              <FileText size={18} />
            </span>
            <span>
              <b>Create payroll preview</b>
              <small>Open the controlled input only when preparing a new payroll run.</small>
            </span>
          </summary>
          <form className="live-form india-payroll-form" onSubmit={create}>
            <label>
              Employee
              <select name="employeeId" required defaultValue="">
                <option value="" disabled>
                  Select employee
                </option>
                {people
                  .filter((person) => person.status === 'ACTIVE')
                  .map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.firstName} {person.lastName} · {person.employeeNumber}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Period start
              <PearlDateInput name="periodStart" ariaLabel="Choose payroll period start" required />
            </label>
            <label>
              Period end
              <PearlDateInput name="periodEnd" ariaLabel="Choose payroll period end" required />
            </label>
            <label>
              Pay date
              <PearlDateInput name="payDate" ariaLabel="Choose pay date" required />
            </label>
            <label>
              Basic pay
              <input name="basePay" type="number" min="0" step="0.01" required />
            </label>
            <label>
              HRA
              <input name="hra" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Special allowance
              <input name="specialAllowance" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Bonus / incentive
              <input name="bonus" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Loss of pay
              <input name="lossOfPay" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Professional tax (enter what your state requires)
              <input name="professionalTax" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Income tax (TDS), leave blank to estimate
              <input name="tds" type="number" min="0" step="0.01" placeholder="Estimated automatically" />
            </label>
            <button
              type="button"
              className="button small secondary"
              disabled={pending !== null}
              onClick={(event) => void previewDeductions(event.currentTarget.form)}
            >
              {pending === 'preview' ? 'Calculating…' : 'Preview deductions'}
            </button>
            {preview && (
              <div className="payroll-preview" role="status">
                <strong>Estimated deductions for this line</strong>
                <span>Provident fund ₹{preview.providentFund.toLocaleString('en-IN')}</span>
                <span>ESIC ₹{preview.esic.toLocaleString('en-IN')}</span>
                <span>
                  Income tax ₹{preview.tds.toLocaleString('en-IN')} a month (₹
                  {preview.incomeTax.annualTax.toLocaleString('en-IN')} a year on ₹
                  {preview.incomeTax.taxableIncome.toLocaleString('en-IN')} taxable)
                </span>
                <span>
                  Estimated net pay before professional tax ₹{preview.estimatedNetPay.toLocaleString('en-IN')}
                </span>
                {preview.notes.map((note) => (
                  <small key={note}>{note}</small>
                ))}
              </div>
            )}
            <button className="button small" disabled={pending !== null}>
              {pending === 'create' ? 'Creating preview…' : 'Create payroll preview'}
            </button>
          </form>
        </details>
      )}
      <div className="live-card-grid payroll-cards">
        {runs.map((run) => {
          const net = run.totals?.net ?? run.items.reduce((sum, item) => sum + Number(item.netPay), 0);
          const gross =
            run.totals?.gross ??
            run.items.reduce((sum, item) => sum + Number(item.basePay) + Number(item.allowances), 0);
          const deductions =
            run.totals?.deductions ?? run.items.reduce((sum, item) => sum + Number(item.deductions), 0);
          const hrNext: Record<string, string> = { DRAFT: 'Validate', VALIDATING: 'Mark ready', APPROVED: 'Mark paid' };
          const next =
            role === 'HR'
              ? hrNext[run.status]
              : role === 'Executive' && run.status === 'READY'
                ? 'Approve payroll'
                : undefined;
          return (
            <article key={run.id}>
              <span>
                <FileText size={20} />
              </span>
              <small>
                {run.status} · {run._count?.items ?? run.items.length} employees
              </small>
              <h3>₹{net.toLocaleString('en-IN')}</h3>
              <div className="payroll-breakdown">
                <b>
                  Gross <em>₹{gross.toLocaleString('en-IN')}</em>
                </b>
                <b>
                  Deductions <em>₹{deductions.toLocaleString('en-IN')}</em>
                </b>
                <b>
                  Net pay <em>₹{net.toLocaleString('en-IN')}</em>
                </b>
              </div>
              <p>
                {new Date(run.periodStart).toLocaleDateString()} – {new Date(run.periodEnd).toLocaleDateString()} · pay{' '}
                {new Date(run.payDate).toLocaleDateString()}
              </p>
              {next && (
                <button disabled={pending !== null} onClick={() => void advance(run)}>
                  {pending === run.id ? 'Updating…' : next}
                  <ChevronRight size={15} />
                </button>
              )}
              {role === 'HR' && run.status === 'READY' && (
                <small title="An organization executive must approve this payroll run">
                  Awaiting organization executive approval
                </small>
              )}
            </article>
          );
        })}
      </div>
      {!runs.length && <Empty label="No payroll runs yet" />}
    </section>
  );
}
