'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Gift } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

import type { RoleName } from '../workspace/workspace-role';
type Person = { id: string; firstName: string; lastName: string; status: string };
type BenefitPlan = {
  id: string;
  code: string;
  name: string;
  description: string;
  provider: string;
  employeeContribution: string;
  employerContribution: string;
  active: boolean;
  enrollments: Array<{ id: string; status: string; employee: { id: string; firstName: string; lastName: string } }>;
  _count: { enrollments: number };
};

export function BenefitsPage({ role }: { role: RoleName }) {
  const [plans, setPlans] = useState<BenefitPlan[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const planRows = await apiGet<BenefitPlan[]>('/benefits');
      setPlans(planRows);
      if (role === 'HR') setPeople(await apiGet<Person[]>('/people'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load benefit plans');
    } finally {
      setLoading(false);
    }
  }, [role]);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setPending('create');
    try {
      await apiRequest('/benefits', {
        method: 'POST',
        body: JSON.stringify({
          ...data,
          employeeContribution: Number(data.employeeContribution),
          employerContribution: Number(data.employerContribution),
        }),
      });
      setMessage('Benefit plan created and available for enrollment.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create benefit plan');
    } finally {
      setPending(null);
    }
  }
  async function enroll(event: React.FormEvent<HTMLFormElement>, planId: string) {
    event.preventDefault();
    const employeeId = String(new FormData(event.currentTarget).get('employeeId') ?? '');
    setPending(`enroll-${planId}`);
    try {
      await apiRequest('/benefits/enrollments', {
        method: 'POST',
        body: JSON.stringify({ planId, ...(employeeId ? { employeeId } : {}) }),
      });
      setMessage('Benefit enrollment recorded.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to enroll');
    } finally {
      setPending(null);
    }
  }
  async function toggle(plan: BenefitPlan) {
    setPending(`toggle-${plan.id}`);
    try {
      await apiRequest(`/benefits/${plan.id}`, { method: 'PATCH', body: JSON.stringify({ active: !plan.active }) });
      setMessage(`Benefit plan ${plan.active ? 'deactivated' : 'activated'}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update benefit plan');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading label="Loading benefit plans" />;
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Connected employee coverage"
        title="Benefits"
        copy="Manage real plan contributions and auditable employee enrollments within the company workspace."
      />
      <Notice text={message} />
      <div className="live-card-grid">
        {plans.map((plan) => (
          <article key={plan.id}>
            <span>
              <Gift size={20} />
            </span>
            <small>
              {plan.code} · {plan.active ? 'ACTIVE' : 'INACTIVE'}
            </small>
            <h3>{plan.name}</h3>
            <p>{plan.description}</p>
            <b>
              {plan.provider} · Employee {Number(plan.employeeContribution).toLocaleString()} · Employer{' '}
              {Number(plan.employerContribution).toLocaleString()}
            </b>
            <em>{plan._count.enrollments} enrolled</em>
            {plan.active && (
              <form className="inline-enrollment" onSubmit={(event) => void enroll(event, plan.id)}>
                {role === 'HR' && (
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
                )}
                <button disabled={pending !== null || (role !== 'HR' && plan.enrollments.length > 0)}>
                  {pending === `enroll-${plan.id}`
                    ? 'Enrolling…'
                    : role !== 'HR' && plan.enrollments.length > 0
                      ? 'Enrolled'
                      : role === 'HR'
                        ? 'Enroll employee'
                        : 'Enroll in plan'}
                  <ChevronRight size={15} />
                </button>
              </form>
            )}
            {role === 'HR' && (
              <button disabled={pending !== null} onClick={() => void toggle(plan)}>
                {pending === `toggle-${plan.id}` ? 'Updating…' : `${plan.active ? 'Deactivate' : 'Activate'} plan`}
              </button>
            )}
          </article>
        ))}
      </div>
      {!plans.length && <Empty label="No benefit plans available" />}
      {role === 'HR' && (
        <details className="ui-disclosure operation-create-disclosure">
          <summary>Add benefit plan</summary>
          <form className="live-form live-form-grid" onSubmit={create}>
            <label>
              Plan code
              <input name="code" placeholder="HEALTH_PLUS" required />
            </label>
            <label>
              Plan name
              <input name="name" required />
            </label>
            <label>
              Provider
              <input name="provider" required />
            </label>
            <label>
              Employee contribution
              <input name="employeeContribution" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label>
              Employer contribution
              <input name="employerContribution" type="number" min="0" step="0.01" defaultValue="0" required />
            </label>
            <label className="wide-field">
              Description
              <textarea name="description" required minLength={10} />
            </label>
            <button className="button small" disabled={pending !== null}>
              <Gift size={16} /> {pending === 'create' ? 'Creating…' : 'Create benefit plan'}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
