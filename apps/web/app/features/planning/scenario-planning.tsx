'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, GitBranch, Plus, RefreshCw, ShieldCheck, Target, Users, type LucideIcon } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import { StatusBadge } from '../../ui-foundation';
import { PearlDateInput } from '../shared/pearl-controls';

type Assumptions = {
  addEmployees: number;
  removeEmployees: number;
  departmentHeadcountTarget: number | null;
  hiringTargetAdjustment: number;
};
type ScenarioResult = {
  baselineHeadcount: number;
  scenarioHeadcount: number;
  headcountChange: number;
  workforceTarget: number;
  baselineWorkforceGap: number;
  workforceGap: number;
  baselineHiringTarget: number;
  scenarioHiringTarget: number;
  relatedHiringGap: {
    baseline: number;
    scenario: number;
    change: number;
    coveredOpenings: number;
    relatedInsightIds: string[];
  };
  departmentImpact:
    | {
        allocation: 'SCOPED';
        departmentId: string;
        departmentName: string;
        baselineHeadcount: number;
        scenarioHeadcount: number;
        change: number;
        target: number;
        gap: number;
      }
    | {
        allocation: 'UNALLOCATED';
        departmentId: null;
        departmentName: null;
        change: number;
        explanation: string;
      };
  explanation?: string[];
  decisionNotice?: string;
};
type Scenario = {
  id: string;
  groupId: string;
  organizationId: string;
  departmentId: string | null;
  department: { id: string; name: string } | null;
  name: string;
  description: string | null;
  baselineFrom: string;
  baselineTo: string;
  assumptions: Assumptions;
  result: ScenarioResult;
  version: number;
  status: 'DRAFT' | 'READY' | 'ARCHIVED' | 'SUPERSEDED';
  isLatest: boolean;
  createdAt: string;
  updatedAt: string;
  versions?: Array<{ id: string; version: number; status: string; isLatest: boolean }>;
};
type ScenarioOptions = {
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  departments: Array<{ id: string; name: string }>;
};

type PlanningMetricTone = 'positive' | 'negative' | 'neutral';

function gapPresentation(value: number) {
  if (value > 0)
    return { display: `+${value}`, note: 'Target exceeds scenario', tone: 'positive' as PlanningMetricTone };
  if (value < 0)
    return { display: String(value), note: 'Scenario exceeds target', tone: 'negative' as PlanningMetricTone };
  return { display: '0', note: 'Target and scenario align', tone: 'neutral' as PlanningMetricTone };
}
type Comparison = {
  scenario: { id: string; version: number };
  against: { id: string | null; name: string; version: number; status: string };
  difference: { headcount: number; workforceGap: number; hiringTarget: number; hiringGap: number };
  methodology: string;
  decisionNotice: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const numberValue = (data: FormData, field: string) => Number(data.get(field) || 0);

export function ScenarioPlanningPage({
  initialScenarioId,
  onCreatePlan,
}: {
  initialScenarioId?: string;
  onCreatePlan?: (scenarioId: string) => void;
}) {
  const [options, setOptions] = useState<ScenarioOptions | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selected, setSelected] = useState<Scenario | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [departmentId, setDepartmentId] = useState('');

  const selectScenario = useCallback(async (id: string) => {
    const [scenario, compared] = await Promise.all([
      apiGet<Scenario>(`/scenarios/${id}`),
      apiGet<Comparison>(`/scenarios/${id}/compare`),
    ]);
    setSelected(scenario);
    setComparison(compared);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [available, rows] = await Promise.all([
        apiGet<ScenarioOptions>('/scenarios/options'),
        apiGet<Scenario[]>('/scenarios'),
      ]);
      setOptions(available);
      setScenarios(rows);
      if (available.scope === 'DEPARTMENT' && available.departments[0]) setDepartmentId(available.departments[0].id);
      const initial = rows.find((scenario) => scenario.id === initialScenarioId) ?? rows[0];
      if (initial) await selectScenario(initial.id);
      else {
        setSelected(null);
        setComparison(null);
      }
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load workforce scenarios');
    } finally {
      setLoading(false);
    }
  }, [initialScenarioId, selectScenario]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createScenario(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const departmentTarget = String(data.get('departmentHeadcountTarget') || '').trim();
    const assumptions = {
      addEmployees: numberValue(data, 'addEmployees'),
      removeEmployees: numberValue(data, 'removeEmployees'),
      hiringTargetAdjustment: numberValue(data, 'hiringTargetAdjustment'),
      ...(departmentId && departmentTarget ? { departmentHeadcountTarget: Number(departmentTarget) } : {}),
    };
    try {
      const scenario = await apiRequest<Scenario>('/scenarios', {
        method: 'POST',
        body: JSON.stringify({
          name: String(data.get('name') || ''),
          description: String(data.get('description') || ''),
          departmentId: departmentId || undefined,
          baselineFrom: String(data.get('baselineFrom')),
          baselineTo: String(data.get('baselineTo')),
          status: data.get('status'),
          assumptions,
        }),
      });
      setMessage('Scenario created from the recorded workforce baseline.');
      form.reset();
      setDepartmentId(options?.scope === 'DEPARTMENT' ? options.departments[0]?.id || '' : '');
      const rows = await apiGet<Scenario[]>('/scenarios');
      setScenarios(rows);
      await selectScenario(scenario.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create scenario');
    }
  }

  async function createVersion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const departmentTarget = String(data.get('departmentHeadcountTarget') || '').trim();
    try {
      const scenario = await apiRequest<Scenario>(`/scenarios/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: data.get('status'),
          assumptions: {
            addEmployees: numberValue(data, 'addEmployees'),
            removeEmployees: numberValue(data, 'removeEmployees'),
            hiringTargetAdjustment: numberValue(data, 'hiringTargetAdjustment'),
            ...(selected.departmentId
              ? { departmentHeadcountTarget: departmentTarget ? Number(departmentTarget) : null }
              : {}),
          },
        }),
      });
      setMessage(`Version ${scenario.version} created; version ${selected.version} remains in the audit history.`);
      setScenarios(await apiGet<Scenario[]>('/scenarios'));
      await selectScenario(scenario.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create scenario version');
    }
  }

  const gap = selected ? gapPresentation(selected.result.workforceGap) : null;
  const summaryRows: Array<{
    label: string;
    value: string | number;
    note: string;
    icon: LucideIcon;
    tone?: PlanningMetricTone;
  }> = selected
    ? [
        { label: 'Baseline', value: selected.result.baselineHeadcount, note: 'Recorded workforce', icon: Users },
        {
          label: 'Target',
          value: selected.result.workforceTarget,
          note: `${selected.result.workforceTarget - selected.result.baselineHeadcount >= 0 ? '+' : ''}${
            selected.result.workforceTarget - selected.result.baselineHeadcount
          } from baseline`,
          icon: Target,
        },
        {
          label: 'Scenario workforce',
          value: selected.result.scenarioHeadcount,
          note: `${selected.result.headcountChange >= 0 ? '+' : ''}${selected.result.headcountChange} from baseline`,
          icon: GitBranch,
        },
        {
          label: 'Remaining gap',
          value: gap?.display ?? selected.result.workforceGap,
          note: gap?.note ?? 'Target minus scenario',
          icon: ArrowRightLeft,
          tone: gap?.tone,
        },
      ]
    : [];

  return (
    <section className="page-surface connected-page scenario-planning-page">
      <header className="scenario-page-heading">
        <div>
          <p className="panel-kicker">Human-led workforce planning</p>
          <h2>Scenario Planning</h2>
          <p>
            What if? Test staffing assumptions against a recorded workforce baseline without changing real employee
            records.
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
          <b>Loading governed scenarios</b>
        </div>
      ) : !options ? (
        <div className="connected-empty" role="alert">
          <ShieldCheck size={22} />
          <b>Scenario planning could not be loaded</b>
          <span>Retry to restore the permitted scope, assumptions and saved scenarios.</span>
          <button type="button" className="button small" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <details className="scenario-create-disclosure">
            <summary>
              <Plus size={16} />
              <span>
                <b>Create scenario</b>
                <small>Record a new hypothetical workforce option</small>
              </span>
            </summary>
            <form className="live-form live-form-grid scenario-create-form" onSubmit={createScenario}>
              <label>
                Scenario name
                <input name="name" maxLength={120} required placeholder="Engineering capacity option" />
              </label>
              <label>
                Scope
                <select
                  value={departmentId}
                  disabled={options?.scope === 'DEPARTMENT'}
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
                Status
                <select name="status" defaultValue="DRAFT">
                  <option value="DRAFT">Draft</option>
                  <option value="READY">Ready for review</option>
                </select>
              </label>
              <label>
                Baseline from
                <PearlDateInput
                  name="baselineFrom"
                  ariaLabel="Baseline from"
                  max={today()}
                  defaultValue={today()}
                  required
                />
              </label>
              <label>
                Baseline to
                <PearlDateInput
                  name="baselineTo"
                  ariaLabel="Baseline to"
                  max={today()}
                  defaultValue={today()}
                  required
                />
              </label>
              <label>
                Add employees
                <input name="addEmployees" type="number" min="0" max="100000" defaultValue="0" required />
              </label>
              <label>
                Remove employees
                <input name="removeEmployees" type="number" min="0" max="100000" defaultValue="0" required />
              </label>
              <label>
                Hiring target adjustment
                <input
                  name="hiringTargetAdjustment"
                  type="number"
                  min="-100000"
                  max="100000"
                  defaultValue="0"
                  required
                />
              </label>
              {departmentId && (
                <label>
                  Department headcount target
                  <input name="departmentHeadcountTarget" type="number" min="0" max="100000" placeholder="Optional" />
                </label>
              )}
              <label className="wide-field">
                Description
                <textarea
                  name="description"
                  maxLength={1000}
                  placeholder="Decision being explored and constraints to remember"
                />
              </label>
              <button className="button small" type="submit">
                <Plus size={16} /> Create scenario
              </button>
            </form>
          </details>

          <div className="scenario-workspace">
            <aside className="scenario-list" aria-label="Workforce scenarios">
              <header>
                <div>
                  <p className="panel-kicker">Saved scenarios</p>
                  <h3>Latest versions</h3>
                </div>
                <button aria-label="Refresh scenarios" onClick={() => void load()}>
                  <RefreshCw size={16} />
                </button>
              </header>
              {scenarios.map((scenario) => (
                <button
                  key={scenario.id}
                  className={selected?.id === scenario.id ? 'active' : ''}
                  onClick={() => void selectScenario(scenario.id)}
                >
                  <span>
                    <GitBranch size={16} /> v{scenario.version}
                  </span>
                  <b>{scenario.name}</b>
                  <small>{scenario.department?.name ?? 'Entire organization'}</small>
                  <StatusBadge status={scenario.status} />
                </button>
              ))}
              {!scenarios.length && <p className="scenario-empty">No scenarios have been created in this scope.</p>}
            </aside>

            {selected && (
              <div className="scenario-detail">
                <header>
                  <div>
                    <div className="planning-status-row">
                      <span>Version {selected.version}</span>
                      <StatusBadge status={selected.status} />
                    </div>
                    <h3>{selected.name}</h3>
                    <p>{selected.description || 'No additional description recorded.'}</p>
                  </div>
                  <span>{selected.department?.name ?? 'Entire organization'}</span>
                </header>
                <div className="live-summary">
                  {summaryRows.map(({ label, value, note, icon: Icon, tone }) => (
                    <article key={label} className={tone ? `planning-metric is-${tone}` : 'planning-metric'}>
                      <span className="blue">
                        <Icon size={18} />
                      </span>
                      <small>{label}</small>
                      <b>{value}</b>
                      <em>{note}</em>
                    </article>
                  ))}
                </div>
                <section className="plan-governance-summary" aria-label="Scenario context">
                  <div>
                    <small>Scope</small>
                    <b>{selected.department?.name ?? 'Entire organization'}</b>
                  </div>
                  <div>
                    <small>Baseline period</small>
                    <b>
                      {selected.baselineFrom.slice(0, 10)} to {selected.baselineTo.slice(0, 10)}
                    </b>
                  </div>
                  <div>
                    <small>Hiring gap</small>
                    <b>
                      {selected.result.relatedHiringGap.scenario} · {selected.result.relatedHiringGap.coveredOpenings}{' '}
                      covered
                    </b>
                  </div>
                  <div>
                    <small>Decision state</small>
                    <b>Hypothetical only</b>
                  </div>
                </section>
                <section className="scenario-explanation">
                  <h4>How this result was calculated</h4>
                  {(selected.result.explanation ?? []).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {selected.result.decisionNotice && <small>{selected.result.decisionNotice}</small>}
                </section>
                {comparison && (
                  <section className="scenario-comparison">
                    <header>
                      <div>
                        <p className="panel-kicker">Version comparison</p>
                        <h4>
                          Compared with {comparison.against.name}
                          {comparison.against.version ? ` v${comparison.against.version}` : ''}
                        </h4>
                      </div>
                    </header>
                    <div>
                      <span>
                        Headcount{' '}
                        <b>
                          {comparison.difference.headcount >= 0 ? '+' : ''}
                          {comparison.difference.headcount}
                        </b>
                      </span>
                      <span>
                        Workforce gap{' '}
                        <b>
                          {comparison.difference.workforceGap >= 0 ? '+' : ''}
                          {comparison.difference.workforceGap}
                        </b>
                      </span>
                      <span>
                        Hiring target{' '}
                        <b>
                          {comparison.difference.hiringTarget >= 0 ? '+' : ''}
                          {comparison.difference.hiringTarget}
                        </b>
                      </span>
                      <span>
                        Hiring gap{' '}
                        <b>
                          {comparison.difference.hiringGap >= 0 ? '+' : ''}
                          {comparison.difference.hiringGap}
                        </b>
                      </span>
                    </div>
                    <small>{comparison.methodology}</small>
                  </section>
                )}
                {selected.status === 'READY' && onCreatePlan && (
                  <section className="plan-recruitment-link" aria-label="Scenario planning next step">
                    <span>
                      <Target size={18} />
                    </span>
                    <div>
                      <small>Scenario → Workforce Plan</small>
                      <b>Ready to turn this option into a governed plan</b>
                      <p>The scenario remains unchanged; the plan stores its own auditable baseline and target.</p>
                    </div>
                    <button className="button small" type="button" onClick={() => onCreatePlan(selected.id)}>
                      Create workforce plan
                    </button>
                  </section>
                )}
                <details className="scenario-create-disclosure scenario-version-disclosure">
                  <summary>
                    <GitBranch size={16} />
                    <span>
                      <b>Create next version</b>
                      <small>Adjust assumptions without changing this saved version</small>
                    </span>
                  </summary>
                  <form
                    key={selected.id}
                    className="live-form live-form-grid scenario-version-form"
                    onSubmit={createVersion}
                  >
                    <label>
                      Add employees
                      <input
                        name="addEmployees"
                        type="number"
                        min="0"
                        max="100000"
                        defaultValue={selected.assumptions.addEmployees}
                        required
                      />
                    </label>
                    <label>
                      Remove employees
                      <input
                        name="removeEmployees"
                        type="number"
                        min="0"
                        max="100000"
                        defaultValue={selected.assumptions.removeEmployees}
                        required
                      />
                    </label>
                    <label>
                      Hiring target adjustment
                      <input
                        name="hiringTargetAdjustment"
                        type="number"
                        min="-100000"
                        max="100000"
                        defaultValue={selected.assumptions.hiringTargetAdjustment}
                        required
                      />
                    </label>
                    {selected.departmentId && (
                      <label>
                        Department headcount target
                        <input
                          name="departmentHeadcountTarget"
                          type="number"
                          min="0"
                          max="100000"
                          defaultValue={selected.assumptions.departmentHeadcountTarget ?? ''}
                          placeholder="Optional"
                        />
                      </label>
                    )}
                    <label>
                      Version status
                      <select name="status" defaultValue={selected.status === 'ARCHIVED' ? 'ARCHIVED' : 'DRAFT'}>
                        <option value="DRAFT">Draft</option>
                        <option value="READY">Ready for review</option>
                        <option value="ARCHIVED">Archived</option>
                      </select>
                    </label>
                    <button className="button small" type="submit">
                      <GitBranch size={16} /> Create next version
                    </button>
                  </form>
                </details>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
