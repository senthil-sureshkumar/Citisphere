'use client';

import { PlanDetail } from './plan-detail';
import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, RefreshCw, ShieldCheck, Target, Users, type LucideIcon } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import { StatusBadge } from '../../ui-foundation';
import { type Plan, type PlanTrace, type PlanOptions, today, addMonths, ownerName, signed, gapTone } from './model';
import { PearlDateInput } from '../shared/pearl-controls';

export function WorkforcePlanningPage({
  canManagePlans = false,
  canDecide = false,
  canCreateRecruitmentDemand = false,
  initialPlanId,
  initialScenarioId,
  onOpenDemand,
}: {
  canManagePlans?: boolean;
  canDecide?: boolean;
  canCreateRecruitmentDemand?: boolean;
  initialPlanId?: string;
  initialScenarioId?: string;
  onOpenDemand?: (demandId: string) => void;
}) {
  const [options, setOptions] = useState<PlanOptions | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<Plan | null>(null);
  const [trace, setTrace] = useState<PlanTrace | null>(null);
  const [traceFailed, setTraceFailed] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const selectPlan = useCallback(async (id: string) => {
    setTraceFailed(false);
    const [plan, planTrace] = await Promise.all([
      apiGet<Plan>(`/workforce-plans/${id}`),
      apiGet<PlanTrace>(`/workforce-plans/${id}/trace`).catch(() => null),
    ]);
    setSelected(plan);
    setTrace(planTrace);
    setTraceFailed(!planTrace);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [available, rows] = await Promise.all([
        apiGet<PlanOptions>('/workforce-plans/options'),
        apiGet<Plan[]>('/workforce-plans'),
      ]);
      setOptions(available);
      setPlans(rows);
      const sourceScenario = available.scenarios.find((scenario) => scenario.id === initialScenarioId);
      if (sourceScenario) {
        setScenarioId(sourceScenario.id);
        setDepartmentId(sourceScenario.departmentId ?? '');
      } else if (available.scope === 'DEPARTMENT' && available.departments[0]) {
        setDepartmentId(available.departments[0].id);
      }
      const initial = rows.find((plan) => plan.id === initialPlanId) ?? rows[0];
      if (initial) await selectPlan(initial.id);
      else setSelected(null);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load workforce plans');
    } finally {
      setLoading(false);
    }
  }, [initialPlanId, initialScenarioId, selectPlan]);

  useEffect(() => {
    void load();
  }, [load]);

  const chosenScenario = options?.scenarios.find((scenario) => scenario.id === scenarioId) ?? null;

  async function createPlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const plan = await apiRequest<Plan>('/workforce-plans', {
        method: 'POST',
        body: JSON.stringify({
          name: String(data.get('name') || ''),
          description: String(data.get('description') || ''),
          planningPeriodStart: String(data.get('planningPeriodStart')),
          planningPeriodEnd: String(data.get('planningPeriodEnd')),
          ownerUserId: String(data.get('ownerUserId') || '') || undefined,
          ...(scenarioId
            ? { selectedScenarioId: scenarioId }
            : {
                departmentId: departmentId || undefined,
                baselineDate: String(data.get('baselineDate')),
                targetHeadcount: Number(data.get('targetHeadcount')),
              }),
        }),
      });
      setMessage('Workforce plan created from the recorded baseline.');
      form.reset();
      setScenarioId('');
      setDepartmentId(options?.scope === 'DEPARTMENT' ? options.departments[0]?.id || '' : '');
      setPlans(await apiGet<Plan[]>('/workforce-plans'));
      await selectPlan(plan.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create workforce plan');
    }
  }

  async function updatePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    try {
      const plan = await apiRequest<Plan>(`/workforce-plans/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: String(data.get('name')),
          planningPeriodStart: String(data.get('planningPeriodStart')),
          planningPeriodEnd: String(data.get('planningPeriodEnd')),
          ownerUserId: String(data.get('ownerUserId')),
          ...(selected.selectedScenarioId ? {} : { targetHeadcount: Number(data.get('targetHeadcount')) }),
        }),
      });
      setMessage('Plan updated and returned to draft review.');
      setPlans(await apiGet<Plan[]>('/workforce-plans'));
      await selectPlan(plan.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update workforce plan');
    }
  }

  async function transition(action: 'submit' | 'approve' | 'reject' | 'archive', reason?: string) {
    if (!selected) return;
    try {
      await apiRequest(`/workforce-plans/${selected.id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(reason ? { reason } : {}),
      });
      const pastTense = { submit: 'submitted', approve: 'approved', reject: 'rejected', archive: 'archived' };
      setMessage(`Plan ${pastTense[action]} successfully.`);
      setPlans(await apiGet<Plan[]>('/workforce-plans'));
      await selectPlan(selected.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Unable to ${action} workforce plan`);
    }
  }

  async function decide(event: React.FormEvent<HTMLFormElement>, action: 'approve' | 'reject') {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') || '');
    await transition(action, reason);
  }

  async function createRecruitmentDemand() {
    if (!selected) return;
    try {
      await apiRequest(`/recruitment/demands/from-workforce-plan/${selected.id}`, { method: 'POST' });
      setMessage('Recruitment demand created and linked to the approved workforce plan.');
      setPlans(await apiGet<Plan[]>('/workforce-plans'));
      await selectPlan(selected.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create recruitment demand');
    }
  }

  const periodStart = chosenScenario?.baselineTo.slice(0, 10) ?? today();
  const summaryRows: Array<{
    label: string;
    value: string | number;
    note: string;
    icon: LucideIcon;
    tone?: 'positive' | 'negative' | 'neutral';
  }> = selected
    ? [
        { label: 'Baseline', value: selected.currentHeadcount, note: 'Recorded workforce', icon: Users },
        { label: 'Target', value: selected.targetHeadcount, note: 'Formal objective', icon: Target },
        {
          label: 'Signed gap',
          value: signed(selected.workforceGap),
          note:
            selected.workforceGap > 0
              ? 'Additional workforce required'
              : selected.workforceGap < 0
                ? 'Target is below baseline'
                : 'Target matches baseline',
          icon: ShieldCheck,
          tone: gapTone(selected.workforceGap),
        },
        {
          label: 'Required change',
          value: signed(selected.requiredChange),
          note: 'Target minus current',
          icon: ClipboardCheck,
        },
      ]
    : [];

  return (
    <section className="page-surface connected-page scenario-planning-page">
      <header className="scenario-page-heading">
        <div>
          <p className="panel-kicker">Governed workforce commitments</p>
          <h2>Governed Workforce Plans</h2>
          <p>
            What are we formally committing to? Turn a recorded baseline or reviewed scenario into an owned, auditable
            plan.
          </p>
        </div>
        <span>
          <ShieldCheck size={17} /> {options?.scope === 'DEPARTMENT' ? 'Department scope' : 'Organization scope'}
        </span>
      </header>
      {message && <div className="connected-notice">{message}</div>}
      {loading ? (
        <div className="connected-empty">
          <span className="live-spinner" />
          <b>Loading workforce plans</b>
        </div>
      ) : !options ? (
        <div className="connected-empty" role="alert">
          <ShieldCheck size={22} />
          <b>Workforce planning could not be loaded</b>
          <span>Retry to restore authorized baselines, scenarios, owners and plans.</span>
          <button type="button" className="button small" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          {canManagePlans && (
            <details className="scenario-create-disclosure">
              <summary>
                <ClipboardCheck size={16} />
                <span>
                  <b>Create workforce plan</b>
                  <small>Start a governed plan from history or a reviewed scenario</small>
                </span>
              </summary>
              <form className="live-form live-form-grid scenario-create-form" onSubmit={createPlan}>
                <label>
                  Plan name
                  <input name="name" maxLength={120} required placeholder="Engineering FY27 workforce plan" />
                </label>
                <label>
                  Source
                  <select
                    value={scenarioId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setScenarioId(id);
                      const scenario = options?.scenarios.find((item) => item.id === id);
                      if (scenario) setDepartmentId(scenario.departmentId || '');
                    }}
                  >
                    <option value="">Direct historical baseline</option>
                    {options?.scenarios.map((scenario) => (
                      <option key={scenario.id} value={scenario.id}>
                        {scenario.name} · v{scenario.version} · {scenario.department?.name ?? 'Organization'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Scope
                  <select
                    value={departmentId}
                    disabled={Boolean(scenarioId) || options?.scope === 'DEPARTMENT'}
                    onChange={(event) => setDepartmentId(event.target.value)}
                  >
                    {options?.scope === 'ORGANIZATION' && <option value="">Entire organization</option>}
                    {options?.departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Planning period start
                  <PearlDateInput
                    name="planningPeriodStart"
                    ariaLabel="Planning period start"
                    defaultValue={periodStart}
                    min={chosenScenario?.baselineTo.slice(0, 10)}
                    required
                  />
                </label>
                <label>
                  Planning period end
                  <PearlDateInput
                    name="planningPeriodEnd"
                    ariaLabel="Planning period end"
                    defaultValue={addMonths(periodStart, 6)}
                    required
                  />
                </label>
                {!scenarioId && (
                  <label>
                    Baseline date
                    <PearlDateInput
                      name="baselineDate"
                      ariaLabel="Baseline date"
                      max={today()}
                      defaultValue={today()}
                      required
                    />
                  </label>
                )}
                {!scenarioId && (
                  <label>
                    Target headcount
                    <input name="targetHeadcount" type="number" min="0" max="1000000" required />
                  </label>
                )}
                <label>
                  Plan owner
                  <select name="ownerUserId" required defaultValue={options?.owners[0]?.id || ''}>
                    {options?.owners.map((owner) => (
                      <option key={owner.id} value={owner.id}>
                        {ownerName(owner)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="wide-field">
                  Description
                  <textarea
                    name="description"
                    maxLength={1000}
                    placeholder="Planning objective, constraints, and review context"
                  />
                </label>
                {chosenScenario && (
                  <div className="plan-source-summary">
                    <b>Scenario baseline: {chosenScenario.result.baselineHeadcount}</b>
                    <span>
                      Target: {chosenScenario.result.workforceTarget} · Gap: {chosenScenario.result.workforceGap}
                    </span>
                  </div>
                )}
                <button className="button small" type="submit">
                  <ClipboardCheck size={16} /> Create workforce plan
                </button>
              </form>
            </details>
          )}

          <div className="scenario-workspace">
            <aside className="scenario-list" aria-label="Workforce plans">
              <header>
                <div>
                  <p className="panel-kicker">Plan register</p>
                  <h3>Current plans</h3>
                </div>
                <button aria-label="Refresh plans" onClick={() => void load()}>
                  <RefreshCw size={16} />
                </button>
              </header>
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  className={`${selected?.id === plan.id ? 'active' : ''} ${
                    plan.status === 'SUBMITTED' ? 'is-pending-decision' : ''
                  }`.trim()}
                  onClick={() => void selectPlan(plan.id)}
                >
                  <span>
                    <ClipboardCheck size={16} /> <StatusBadge status={plan.status} />
                  </span>
                  <b>{plan.name}</b>
                  <small>
                    {plan.department?.name ?? 'Entire organization'} · gap {signed(plan.workforceGap)}
                  </small>
                </button>
              ))}
              {!plans.length && <p className="scenario-empty">No workforce plans exist in this scope.</p>}
            </aside>

            {selected && (
              <PlanDetail
                selected={selected}
                trace={trace}
                traceFailed={traceFailed}
                options={options}
                actions={{ updatePlan, transition, decide, createRecruitmentDemand }}
                summaryRows={summaryRows}
                permissions={{ canManagePlans, canDecide, canCreateRecruitmentDemand, onOpenDemand }}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
