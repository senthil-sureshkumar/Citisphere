'use client';

import { formatDate } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, FileCheck2, Laptop, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import { PearlDateInput } from '../shared/pearl-controls';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

import type { RoleName } from '../workspace/workspace-role';
type Person = { id: string; firstName: string; lastName: string; employeeNumber: string; status: string };
type AssetRow = {
  id: string;
  assetTag: string;
  name: string;
  category: string;
  serialNumber?: string | null;
  status: string;
  assignedAt?: string | null;
  returnedAt?: string | null;
  employee?: { id: string; firstName: string; lastName: string; employeeNumber: string } | null;
};
type ExpenseClaim = {
  id: string;
  category: string;
  amount: string;
  currency: string;
  incurredOn: string;
  description: string;
  status: string;
  decisionNote?: string | null;
  createdAt: string;
  employee: { id: string; firstName: string; lastName: string; employeeNumber: string };
};

export function AssetsExpensesPage({
  role: workspaceRole,
  mode,
  personal = false,
}: {
  role: RoleName;
  mode: string;
  personal?: boolean;
}) {
  // The personal workspace is self-only, so it must not offer HR's organization data or controls.
  const role: RoleName = personal ? 'Employee' : workspaceRole;
  const scopeQuery = personal ? '?scope=mine' : '';
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseClaim[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const showAssets = mode !== 'Expenses';
  const showExpenses = mode !== 'Assets';
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [assetRows, expenseRows, employeeRows] = await Promise.all([
        showAssets ? apiGet<AssetRow[]>(`/hr-operations/assets${scopeQuery}`) : Promise.resolve([]),
        showExpenses ? apiGet<ExpenseClaim[]>(`/hr-operations/expenses${scopeQuery}`) : Promise.resolve([]),
        role === 'HR' ? apiGet<Person[]>('/people') : Promise.resolve([]),
      ]);
      setAssets(assetRows);
      setExpenses(expenseRows);
      setPeople(employeeRows);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load assets and expenses');
    } finally {
      setLoading(false);
    }
  }, [role, scopeQuery, showAssets, showExpenses]);
  useEffect(() => {
    void load();
  }, [load]);
  async function submitExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      await apiRequest('/hr-operations/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...data, amount: Number(data.amount) }),
      });
      setMessage('Expense claim submitted for review.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit expense claim');
    }
  }
  async function createAsset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await apiRequest('/hr-operations/assets', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      setMessage('Asset added to the company register.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create asset');
    }
  }
  async function assignAsset(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const employeeId = String(new FormData(event.currentTarget).get('employeeId') ?? '');
    try {
      await apiRequest(`/hr-operations/assets/${id}/assign`, { method: 'PATCH', body: JSON.stringify({ employeeId }) });
      setMessage('Asset assigned and recorded in the audit trail.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to assign asset');
    }
  }
  async function returnAsset(id: string) {
    try {
      await apiRequest(`/hr-operations/assets/${id}/return`, {
        method: 'PATCH',
        body: JSON.stringify({ note: 'Returned through People Operations' }),
      });
      setMessage('Asset returned to available inventory.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to return asset');
    }
  }
  async function decideExpense(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`/hr-operations/expenses/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          note:
            status === 'APPROVED'
              ? 'Receipts and policy checks completed.'
              : 'Claim requires correction or additional evidence.',
        }),
      });
      setMessage(`Expense ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to decide expense');
    }
  }
  async function payExpense(id: string) {
    try {
      await apiRequest(`/hr-operations/expenses/${id}/paid`, { method: 'PATCH', body: '{}' });
      setMessage('Expense marked as paid.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to mark expense paid');
    }
  }
  const assetAvailable = assets.filter((item) => item.status === 'AVAILABLE').length;
  const expensePending = expenses.filter((item) => item.status === 'SUBMITTED').length;
  const expenseApproved = expenses.filter((item) => item.status === 'APPROVED').length;
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow={role === 'HR' ? 'Company operations' : 'Employee self-service'}
        title={mode === 'Assets' ? 'My assets' : mode === 'Expenses' ? 'My expenses' : 'Assets & expenses'}
        copy={
          role === 'HR'
            ? 'Manage accountable equipment custody and reimbursements with company-isolated, auditable workflows.'
            : 'Review equipment assigned to you and submit expense claims without leaving your private workspace.'
        }
      />
      <Notice text={message} />
      <div className="live-summary">
        {showAssets && (
          <article>
            <span className="blue">
              <Laptop size={18} />
            </span>
            <small>Assets in scope</small>
            <b>{assets.length}</b>
            <em>{assetAvailable} available</em>
          </article>
        )}
        {showAssets && (
          <article>
            <span className="green">
              <ShieldCheck size={18} />
            </span>
            <small>Assigned</small>
            <b>{assets.filter((item) => item.status === 'ASSIGNED').length}</b>
            <em>Custody recorded</em>
          </article>
        )}
        {showExpenses && (
          <article>
            <span className="orange">
              <FileCheck2 size={18} />
            </span>
            <small>Submitted claims</small>
            <b>{expensePending}</b>
            <em>Awaiting decision</em>
          </article>
        )}
        {showExpenses && (
          <article>
            <span className="green">
              <CheckCircle2 size={18} />
            </span>
            <small>Approved</small>
            <b>{expenseApproved}</b>
            <em>Awaiting payment</em>
          </article>
        )}
      </div>
      {showExpenses && (
        <details className="ui-disclosure operation-create-disclosure">
          <summary>
            <span>
              <FileCheck2 size={18} />
            </span>
            <span>
              <b>Submit an expense</b>
              <small>Open the claim form when a new reimbursement needs review.</small>
            </span>
          </summary>
          <form className="live-form live-form-grid" onSubmit={submitExpense}>
            <label>
              Category
              <select name="category" required>
                <option>Travel</option>
                <option>Meals</option>
                <option>Equipment</option>
                <option>Training</option>
                <option>Home office</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Amount
              <input name="amount" type="number" min="0.01" step="0.01" required />
            </label>
            <label>
              Currency
              <select name="currency" defaultValue="INR">
                <option>INR</option>
                <option>USD</option>
                <option>EUR</option>
                <option>GBP</option>
              </select>
            </label>
            <label>
              Expense date
              <PearlDateInput name="incurredOn" ariaLabel="Choose expense date" required />
            </label>
            <label className="wide-field">
              Business purpose
              <textarea name="description" minLength={10} maxLength={1000} required />
            </label>
            <button className="button small">
              <FileCheck2 size={16} />
              Submit expense
            </button>
          </form>
        </details>
      )}
      {showAssets && role === 'HR' && (
        <details className="ui-disclosure operation-create-disclosure">
          <summary>
            <span>
              <Laptop size={18} />
            </span>
            <span>
              <b>Add an asset</b>
              <small>Open the form to add equipment to the current register.</small>
            </span>
          </summary>
          <form className="live-form live-form-grid" onSubmit={createAsset}>
            <label>
              Asset tag
              <input name="assetTag" placeholder="LAP-1042" required />
            </label>
            <label>
              Asset name
              <input name="name" placeholder="MacBook Pro 14" required />
            </label>
            <label>
              Category
              <select name="category">
                <option>Laptop</option>
                <option>Phone</option>
                <option>Monitor</option>
                <option>Access card</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Serial number
              <input name="serialNumber" placeholder="Optional" />
            </label>
            <button className="button small">
              <Laptop size={16} />
              Add asset
            </button>
          </form>
        </details>
      )}
      {loading ? (
        <Loading />
      ) : (
        <>
          {showAssets && (
            <div className="live-card-grid">
              {assets.map((asset) => (
                <article key={asset.id}>
                  <span>
                    <Laptop size={20} />
                  </span>
                  <small>
                    {asset.assetTag} · {asset.status}
                  </small>
                  <h3>{asset.name}</h3>
                  <p>
                    {asset.category}
                    {asset.serialNumber ? ` · ${asset.serialNumber}` : ''}
                  </p>
                  <b>
                    {asset.employee
                      ? `Assigned to ${asset.employee.firstName} ${asset.employee.lastName}`
                      : 'Available inventory'}
                  </b>
                  {role === 'HR' && asset.status === 'AVAILABLE' && (
                    <form className="inline-enrollment" onSubmit={(event) => void assignAsset(event, asset.id)}>
                      <select name="employeeId" required defaultValue="">
                        <option value="" disabled>
                          Select employee
                        </option>
                        {people
                          .filter((person) => person.status === 'ACTIVE')
                          .map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.firstName} {person.lastName}
                            </option>
                          ))}
                      </select>
                      <button>
                        Assign
                        <ChevronRight size={15} />
                      </button>
                    </form>
                  )}
                  {role === 'HR' && asset.status === 'ASSIGNED' && (
                    <button onClick={() => void returnAsset(asset.id)}>
                      Record return
                      <RotateCcw size={15} />
                    </button>
                  )}
                </article>
              ))}
              {!assets.length && <Empty label="No assets in your scope" />}
            </div>
          )}
          {showExpenses && (
            <div className="live-request-list">
              {expenses.map((claim) => (
                <article key={claim.id}>
                  <span>
                    {claim.employee.firstName[0]}
                    {claim.employee.lastName[0]}
                  </span>
                  <div>
                    <b>
                      {claim.employee.firstName} {claim.employee.lastName} · {claim.category}
                    </b>
                    <small>
                      {formatDate(claim.incurredOn)} · {claim.currency} {Number(claim.amount).toLocaleString()}
                    </small>
                    <em>
                      {claim.description}
                      {claim.decisionNote ? ` · ${claim.decisionNote}` : ''}
                    </em>
                  </div>
                  <strong
                    className={
                      claim.status === 'APPROVED' || claim.status === 'PAID'
                        ? 'healthy'
                        : claim.status === 'REJECTED'
                          ? 'attention'
                          : ''
                    }
                  >
                    {claim.status}
                  </strong>
                  {role === 'HR' && claim.status === 'SUBMITTED' && (
                    <footer>
                      <button onClick={() => void decideExpense(claim.id, 'REJECTED')}>Reject</button>
                      <button onClick={() => void decideExpense(claim.id, 'APPROVED')}>Approve</button>
                    </footer>
                  )}
                  {role === 'HR' && claim.status === 'APPROVED' && (
                    <footer>
                      <button onClick={() => void payExpense(claim.id)}>Mark paid</button>
                    </footer>
                  )}
                </article>
              ))}
              {!expenses.length && <Empty label="No expense claims in your scope" />}
            </div>
          )}
        </>
      )}
    </section>
  );
}
