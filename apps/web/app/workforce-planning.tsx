'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Target,
  Users,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { apiGet, apiRequest } from './api';

type PlanStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
type Plan = {
  id: string;
  organizationId: string;
  departmentId: string | null;
  department: { id: string; name: string } | null;
  selectedScenarioId: string | null;
  selectedScenario: { id: string; name: string; version: number; status?: string } | null;
  name: string;
  description: string | null;
  planningPeriodStart: string;
  planningPeriodEnd: string;
  baselineDate: string;
  currentHeadcount: number;
  targetHeadcount: number;
  requiredChange: number;
  workforceGap: number;
  departmentAllocation: Record<string, unknown> | null;
  teamAllocation: null;
  ownerUserId: string;
  owner: { id: string; email: string; employee?: { firstName: string; lastName: string } | null };
  status: PlanStatus;
  approvalState: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  decisionReason: string | null;
  decisionAt: string | null;
  createdAt: string;
  updatedAt: string;
  auditHistory?: Array<{
    id: string;
    action: string;
    reason: string | null;
    createdAt: string;
    actor: { email: string } | null;
  }>;
  recruitmentDemand: {
    id: string;
    requiredHeadcount: number;
    status: 'OPEN' | 'FULFILLED' | 'CANCELLED';
    createdAt: string;
    jobOpening: { id: string; title: string; headcount: number; status: string } | null;
  } | null;
};
type PlanOptions = {
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  departments: Array<{ id: string; name: string }>;
  scenarios: Array<{
    id: string;
    name: string;
    version: number;
    departmentId: string | null;
    baselineTo: string;
    result: { baselineHeadcount: number; workforceTarget: number; workforceGap: number };
    department: { id: string; name: string } | null;
  }>;
  owners: Array<{
    id: string;
    email: string;
    employee: { firstName: string; lastName: string } | null;
  }>;
};

const today = () => new Date().toISOString().slice(0, 10);
const addMonths = (date: string, months: number) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 10);
};
const ownerName = (owner: Plan['owner'] | PlanOptions['owners'][number]) =>
  owner.employee ? `${owner.employee.firstName} ${owner.employee.lastName}` : owner.email;

export function WorkforcePlanningPage({
  canCreateRecruitmentDemand = false,
  initialPlanId,
  initialScenarioId,
  onOpenDemand,
}: {
  canCreateRecruitmentDemand?: boolean;
  initialPlanId?: string;
  initialScenarioId?: string;
  onOpenDemand?: (demandId: string) => void;
}) {
  const [options, setOptions] = useState<PlanOptions | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<Plan | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const selectPlan = useCallback(async (id: string) => {
    setSelected(await apiGet<Plan>(`/workforce-plans/${id}`));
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
      setMessage(`Plan ${action === 'submit' ? 'submitted' : `${action}d`} successfully.`);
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
  const summaryRows: Array<[string, number, string, LucideIcon]> = selected
    ? [
        ['Current', selected.currentHeadcount, 'Recorded baseline', Users],
        ['Target', selected.targetHeadcount, 'Approved intent', Target],
        ['Required change', selected.requiredChange, 'Target minus current', ClipboardCheck],
        ['Workforce gap', selected.workforceGap, 'Signed gap', ShieldCheck],
      ]
    : [];

  return (
    <section className="page-surface connected-page scenario-planning-page">
      <header className="scenario-page-heading">
        <div>
          <p className="panel-kicker">Governed workforce commitments</p>
          <h2>Governed Workforce Plans</h2>
          <p>Turn recorded workforce baselines or reviewed scenarios into owned, auditable headcount plans.</p>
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
                <input
                  name="planningPeriodStart"
                  type="date"
                  defaultValue={periodStart}
                  min={chosenScenario?.baselineTo.slice(0, 10)}
                  required
                />
              </label>
              <label>
                Planning period end
                <input name="planningPeriodEnd" type="date" defaultValue={addMonths(periodStart, 6)} required />
              </label>
              {!scenarioId && (
                <label>
                  Baseline date
                  <input name="baselineDate" type="date" max={today()} defaultValue={today()} required />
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
                  className={selected?.id === plan.id ? 'active' : ''}
                  onClick={() => void selectPlan(plan.id)}
                >
                  <span>
                    <ClipboardCheck size={16} /> {plan.status}
                  </span>
                  <b>{plan.name}</b>
                  <small>
                    {plan.department?.name ?? 'Entire organization'} · gap {plan.workforceGap}
                  </small>
                </button>
              ))}
              {!plans.length && <p className="scenario-empty">No workforce plans exist in this scope.</p>}
            </aside>

            {selected && (
              <div className="scenario-detail workforce-plan-detail">
                <header>
                  <div>
                    <p className="panel-kicker">
                      {selected.status} · {selected.approvalState.replaceAll('_', ' ')}
                    </p>
                    <h3>{selected.name}</h3>
                    <p>{selected.description || 'No additional planning context recorded.'}</p>
                  </div>
                  <span>{selected.department?.name ?? 'Entire organization'}</span>
                </header>
                <div className="live-summary">
                  {summaryRows.map(([label, value, note, Icon]) => (
                    <article key={String(label)}>
                      <span className="blue">
                        <Icon size={18} />
                      </span>
                      <small>{String(label)}</small>
                      <b>{String(value)}</b>
                      <em>{String(note)}</em>
                    </article>
                  ))}
                </div>
                <section className="plan-governance-summary">
                  <div>
                    <small>Planning period</small>
                    <b>
                      {selected.planningPeriodStart.slice(0, 10)} to {selected.planningPeriodEnd.slice(0, 10)}
                    </b>
                  </div>
                  <div>
                    <small>Owner</small>
                    <b>{ownerName(selected.owner)}</b>
                  </div>
                  <div>
                    <small>Source</small>
                    <b>
                      {selected.selectedScenario
                        ? `${selected.selectedScenario.name} v${selected.selectedScenario.version}`
                        : 'Workforce history'}
                    </b>
                  </div>
                  <div>
                    <small>Team allocation</small>
                    <b>Not allocated</b>
                  </div>
                </section>

                <section className="plan-recruitment-link" aria-label="Linked recruitment demand">
                  <span>
                    <BriefcaseBusiness size={18} />
                  </span>
                  <div>
                    <small>Workforce Plan → Recruitment Demand</small>
                    {selected.recruitmentDemand ? (
                      <>
                        <b>
                          {selected.recruitmentDemand.status} · {selected.recruitmentDemand.requiredHeadcount} required
                        </b>
                        <p>Linked {new Date(selected.recruitmentDemand.createdAt).toLocaleString()}</p>
                        {selected.recruitmentDemand.jobOpening && (
                          <p>
                            Job opening: {selected.recruitmentDemand.jobOpening.title} ·{' '}
                            {selected.recruitmentDemand.jobOpening.headcount} positions ·{' '}
                            {selected.recruitmentDemand.jobOpening.status}
                          </p>
                        )}
                      </>
                    ) : selected.status === 'APPROVED' && selected.workforceGap > 0 ? (
                      <>
                        <b>Approved gap awaiting HR action</b>
                        <p>No candidates or job openings are created automatically.</p>
                      </>
                    ) : (
                      <>
                        <b>Not eligible</b>
                        <p>Demand requires an approved plan with a positive workforce gap.</p>
                      </>
                    )}
                  </div>
                  {canCreateRecruitmentDemand &&
                    selected.status === 'APPROVED' &&
                    selected.workforceGap > 0 &&
                    !selected.recruitmentDemand && (
                      <button className="button small" onClick={() => void createRecruitmentDemand()}>
                        Create recruitment demand
                      </button>
                    )}
                  {selected.recruitmentDemand && onOpenDemand && (
                    <button
                      className="button small secondary"
                      type="button"
                      onClick={() => onOpenDemand(selected.recruitmentDemand!.id)}
                    >
                      Open recruitment demand
                    </button>
                  )}
                </section>

                {(selected.status === 'DRAFT' || selected.status === 'REJECTED') && (
                  <form
                    key={selected.id}
                    className="live-form live-form-grid scenario-version-form"
                    onSubmit={updatePlan}
                  >
                    <label>
                      Plan name
                      <input name="name" defaultValue={selected.name} required maxLength={120} />
                    </label>
                    <label>
                      Period start
                      <input
                        name="planningPeriodStart"
                        type="date"
                        defaultValue={selected.planningPeriodStart.slice(0, 10)}
                        min={selected.baselineDate.slice(0, 10)}
                        required
                      />
                    </label>
                    <label>
                      Period end
                      <input
                        name="planningPeriodEnd"
                        type="date"
                        defaultValue={selected.planningPeriodEnd.slice(0, 10)}
                        required
                      />
                    </label>
                    {!selected.selectedScenarioId && (
                      <label>
                        Target headcount
                        <input
                          name="targetHeadcount"
                          type="number"
                          min="0"
                          max="1000000"
                          defaultValue={selected.targetHeadcount}
                          required
                        />
                      </label>
                    )}
                    <label>
                      Owner
                      <select name="ownerUserId" defaultValue={selected.ownerUserId}>
                        {options?.owners.map((owner) => (
                          <option key={owner.id} value={owner.id}>
                            {ownerName(owner)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="button small" type="submit">
                      <RefreshCw size={16} /> Save draft
                    </button>
                  </form>
                )}

                <div className="plan-workflow-actions">
                  {selected.status === 'DRAFT' && (
                    <button className="button small" onClick={() => void transition('submit')}>
                      <Send size={16} /> Submit for approval
                    </button>
                  )}
                  {selected.status === 'SUBMITTED' && (
                    <>
                      <form onSubmit={(event) => void decide(event, 'approve')}>
                        <input name="reason" maxLength={500} required placeholder="Approval evidence" />
                        <button className="button small">
                          <CheckCircle2 size={16} /> Approve
                        </button>
                      </form>
                      <form onSubmit={(event) => void decide(event, 'reject')}>
                        <input name="reason" maxLength={500} required placeholder="Required revision" />
                        <button className="button small">
                          <XCircle size={16} /> Reject
                        </button>
                      </form>
                    </>
                  )}
                  {selected.status !== 'ARCHIVED' && (
                    <button className="button small secondary" onClick={() => void transition('archive')}>
                      <Archive size={16} /> Archive
                    </button>
                  )}
                </div>

                <section className="scenario-explanation">
                  <h4>Audit history</h4>
                  {selected.auditHistory?.map((entry) => (
                    <p key={entry.id}>
                      <b>{entry.action.replaceAll('_', ' ')}</b> · {entry.actor?.email ?? 'System'} ·{' '}
                      {new Date(entry.createdAt).toLocaleString()}
                      {entry.reason ? ` · ${entry.reason}` : ''}
                    </p>
                  ))}
                  {!selected.auditHistory?.length && <p>No audit events recorded.</p>}
                  <small>
                    This plan supports human workforce decisions. Recruitment demand does not create candidates, job
                    openings, or employment decisions.
                  </small>
                </section>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
