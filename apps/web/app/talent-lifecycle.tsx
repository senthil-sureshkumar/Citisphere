'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';
import { AppButton, ErrorState } from './ui-foundation';
import './talent-lifecycle.css';

type Person = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  department?: { id: string; name: string } | null;
};
type Department = { id: string; name: string };
type Job = {
  id: string;
  title: string;
  location: string;
  employmentType: string;
  headcount: number;
  status: string;
  department?: Department | null;
  recruitmentDemand?: {
    id: string;
    requiredHeadcount: number;
    workforcePlan: { id: string; name: string };
  } | null;
  _count: { applications: number };
};
type Application = {
  id: string;
  stage: string;
  convertedAt?: string | null;
  employee?: { id: string; employeeNumber: string; status: string } | null;
  candidate: { firstName: string; lastName: string; email: string; source: string };
  jobOpening: { id: string; title: string; departmentId?: string | null; department?: Department | null };
};
type TemplateTask = { id: string; title: string; description?: string | null; offsetDays: number; sortOrder: number };
type Template = {
  id: string;
  code: string;
  name: string;
  type: 'ONBOARDING' | 'OFFBOARDING';
  active: boolean;
  tasks: TemplateTask[];
  _count?: { plans: number };
};
type PlanTask = { id: string; title: string; description?: string | null; status: string; dueAt?: string | null };
type Plan = {
  id: string;
  type: 'ONBOARDING' | 'OFFBOARDING';
  status: string;
  targetDate: string;
  template?: { id: string; name: string } | null;
  employee: Person;
  tasks: PlanTask[];
};
const stages = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'];
const pretty = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (letter) => letter.toUpperCase());
const dateValue = () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

function Feedback({ message, error }: { message: string; error: boolean }) {
  return message ? (
    <div className={`talent-feedback${error ? ' error' : ''}`}>
      {error ? <X size={17} /> : <CheckCircle2 size={17} />}
      <span>{message}</span>
    </div>
  ) : null;
}
function Loading() {
  return (
    <div className="talent-empty">
      <span className="live-spinner" />
      <b>Loading connected records</b>
    </div>
  );
}

export function ConnectedRecruitmentPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<Application | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [j, a, d, p, t] = await Promise.all([
        apiGet<Job[]>('/recruitment/jobs'),
        apiGet<Application[]>('/recruitment/applications'),
        apiGet<Department[]>('/organization/departments'),
        apiGet<Person[]>('/people'),
        apiGet<Template[]>('/lifecycle/templates'),
      ]);
      setJobs(j);
      setApps(a);
      setDepartments(d);
      setPeople(p);
      setTemplates(t.filter((item) => item.type === 'ONBOARDING' && item.active));
      setError(false);
    } catch (reason) {
      setError(true);
      setLoadFailed(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to load recruitment');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function move(id: string, stage: string) {
    try {
      await apiRequest(`/recruitment/applications/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) });
      setError(false);
      setMessage(`Candidate moved to ${pretty(stage)}.`);
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to update candidate stage');
    }
  }
  async function hire(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const body = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== ''));
    try {
      const result = await apiRequest<{
        employee: { firstName: string; lastName: string; employeeNumber: string };
        invitation: { email: string };
      }>(`/recruitment/applications/${selected.id}/convert`, { method: 'POST', body: JSON.stringify(body) });
      setError(false);
      setMessage(
        `${result.employee.firstName} ${result.employee.lastName} is now ${result.employee.employeeNumber}. An activation email was queued for ${result.invitation.email}.`,
      );
      setSelected(null);
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to convert candidate');
    }
  }
  const metrics = useMemo(
    () => [
      { label: 'Open roles', value: jobs.filter((j) => j.status === 'OPEN').length, note: 'Approved requisitions' },
      {
        label: 'Active candidates',
        value: apps.filter((a) => !['HIRED', 'REJECTED'].includes(a.stage)).length,
        note: 'Across the pipeline',
      },
      { label: 'Interviews', value: apps.filter((a) => a.stage === 'INTERVIEW').length, note: 'Ready for review' },
      { label: 'Offers', value: apps.filter((a) => a.stage === 'OFFER').length, note: 'Ready to convert' },
    ],
    [jobs, apps],
  );
  return (
    <section className="page-surface talent-page">
      <header className="talent-heading">
        <div>
          <p>CONNECTED TALENT ACQUISITION</p>
          <h2>Recruitment</h2>
          <span>
            Move candidates from application to a real employee record, secure invitation and onboarding plan.
          </span>
        </div>
        <button className="talent-secondary" onClick={() => void load()}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>
      <Feedback message={message} error={error} />
      <div className="talent-metrics">
        {metrics.map((item, index) => (
          <article key={item.label}>
            <span className={`tone-${index}`}>
              <BriefcaseBusiness size={18} />
            </span>
            <small>{item.label}</small>
            <b>{item.value}</b>
            <em>{item.note}</em>
          </article>
        ))}
      </div>
      {loading ? (
        <Loading />
      ) : loadFailed ? (
        <ErrorState
          title="Recruitment could not be loaded"
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      ) : (
        <>
          <div className="job-context">
            {jobs.map((job) => (
              <article key={job.id}>
                <span>{job.status}</span>
                <b>{job.title}</b>
                <small>
                  {job.department?.name ?? 'Organization'} · {job.location} · {job.headcount} position
                  {job.headcount === 1 ? '' : 's'}
                </small>
                {job.recruitmentDemand && <small>From plan: {job.recruitmentDemand.workforcePlan.name}</small>}
                <strong>{job._count.applications} applicants</strong>
              </article>
            ))}
          </div>
          <div className="talent-pipeline-shell" tabIndex={0} aria-label="Candidate pipeline">
            <div className="talent-pipeline">
              {stages.map((stage) => (
                <section key={stage}>
                  <header>
                    <b>{pretty(stage)}</b>
                    <span>{apps.filter((app) => app.stage === stage).length}</span>
                  </header>
                  <div>
                    {apps
                      .filter((app) => app.stage === stage)
                      .map((app) => (
                        <article key={app.id}>
                          <div className="candidate-avatar">
                            {app.candidate.firstName[0]}
                            {app.candidate.lastName[0]}
                          </div>
                          <div className="candidate-copy">
                            <b>
                              {app.candidate.firstName} {app.candidate.lastName}
                            </b>
                            <small>{app.jobOpening.title}</small>
                            <em>{app.candidate.source}</em>
                          </div>
                          {app.stage === 'OFFER' ? (
                            <button className="hire-action" onClick={() => setSelected(app)}>
                              <UserRoundCheck size={15} />
                              Hire
                            </button>
                          ) : app.stage === 'HIRED' ? (
                            <span className="hired-pill">
                              <Check size={14} />
                              Employee
                            </span>
                          ) : (
                            <select
                              aria-label={`Move ${app.candidate.firstName}`}
                              value={app.stage}
                              onChange={(e) => void move(app.id, e.target.value)}
                            >
                              {stages.map((value) => (
                                <option key={value} value={value}>
                                  {pretty(value)}
                                </option>
                              ))}
                            </select>
                          )}
                        </article>
                      ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
      {selected && (
        <div className="talent-modal" role="dialog" aria-modal="true">
          <form onSubmit={hire}>
            <header>
              <span>
                <UserRoundCheck size={21} />
              </span>
              <div>
                <small>CONNECTED HIRE</small>
                <h3>Welcome {selected.candidate.firstName}</h3>
                <p>Create the employee, activation invitation and onboarding plan together.</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close">
                <X size={18} />
              </button>
            </header>
            <div className="hire-flow">
              <span>
                <b>1</b>Employee record
              </span>
              <ChevronRight size={15} />
              <span>
                <b>2</b>Activation email
              </span>
              <ChevronRight size={15} />
              <span>
                <b>3</b>Onboarding plan
              </span>
            </div>
            <div className="talent-form-grid">
              <label>
                Employee number
                <input name="employeeNumber" placeholder="EMP-1042" required />
              </label>
              <label>
                Start date
                <PearlDateInput
                  name="startDate"
                  defaultValue={dateValue()}
                  ariaLabel="Choose employee start date"
                  required
                />
              </label>
              <label className="wide">
                Job title
                <input name="jobTitle" defaultValue={selected.jobOpening.title} required />
              </label>
              <label>
                Department
                <select name="departmentId" defaultValue={selected.jobOpening.department?.id ?? ''}>
                  <option value="">No department</option>
                  {departments.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Manager
                <select name="managerId" defaultValue="">
                  <option value="">Assign later</option>
                  {people.map((person) => (
                    <option value={person.id} key={person.id}>
                      {person.firstName} {person.lastName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Onboarding template
                <select name="templateId" defaultValue={templates[0]?.id ?? ''}>
                  <option value="">Standard checklist</option>
                  {templates.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name} · {item.tasks.length} tasks
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <footer>
              <button type="button" className="talent-secondary" onClick={() => setSelected(null)}>
                Cancel
              </button>
              <button className="talent-primary">
                <Sparkles size={16} />
                Create connected hire
              </button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}

export function LifecycleOperationsPage({
  initialType = 'ONBOARDING',
}: {
  initialType?: 'ONBOARDING' | 'OFFBOARDING';
}) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [tab, setTab] = useState<'plans' | 'templates'>('plans');
  const [type, setType] = useState<'ONBOARDING' | 'OFFBOARDING'>(initialType);
  const [showPlan, setShowPlan] = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [p, t, e] = await Promise.all([
        apiGet<Plan[]>('/lifecycle/plans'),
        apiGet<Template[]>('/lifecycle/templates'),
        apiGet<Person[]>('/people'),
      ]);
      setPlans(p);
      setTemplates(t);
      setPeople(e);
      setError(false);
    } catch (reason) {
      setError(true);
      setLoadFailed(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to load lifecycle operations');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function task(id: string, status: string) {
    try {
      await apiRequest(`/lifecycle/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: status === 'COMPLETE' ? 'IN_PROGRESS' : 'COMPLETE' }),
      });
      setError(false);
      setMessage('Checklist progress saved.');
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to update task');
    }
  }
  async function createPlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(Array.from(new FormData(form)).filter(([, value]) => value !== ''));
    try {
      await apiRequest('/lifecycle/plans', { method: 'POST', body: JSON.stringify(body) });
      form.reset();
      setShowPlan(false);
      setError(false);
      setMessage(`${pretty(type)} plan created from the selected template.`);
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to create plan');
    }
  }
  async function createTemplate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const tasks = String(data.get('tasks') ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const match = line.match(/^(-?\d+)\s*\|\s*(.+)$/);
        return { offsetDays: match ? Number(match[1]) : index, title: match ? match[2] : line };
      });
    try {
      await apiRequest('/lifecycle/templates', {
        method: 'POST',
        body: JSON.stringify({ code: data.get('code'), name: data.get('name'), type: data.get('type'), tasks }),
      });
      form.reset();
      setShowTemplate(false);
      setError(false);
      setMessage('Reusable lifecycle template created.');
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to create template');
    }
  }
  async function toggle(template: Template) {
    try {
      await apiRequest(`/lifecycle/templates/${template.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !template.active }),
      });
      setError(false);
      setMessage(`${template.name} ${template.active ? 'deactivated' : 'activated'}.`);
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to update template');
    }
  }
  async function remove(template: Template) {
    if (!window.confirm(`Delete ${template.name}? Used templates should be deactivated instead.`)) return;
    try {
      await apiRequest(`/lifecycle/templates/${template.id}`, { method: 'DELETE' });
      setError(false);
      setMessage('Unused template deleted.');
      await load();
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'Unable to delete template');
    }
  }
  const visiblePlans = plans.filter((plan) => plan.type === type);
  const visibleTemplates = templates.filter((template) => template.type === type);
  return (
    <section className="page-surface talent-page">
      <header className="talent-heading">
        <div>
          <p>EMPLOYEE LIFECYCLE OPERATIONS</p>
          <h2>{type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding'}</h2>
          <span>Reusable playbooks, accountable checklists and employee milestones on one trusted record.</span>
        </div>
        <div className="talent-heading-actions">
          <button
            className="talent-secondary"
            onClick={() => setType(type === 'ONBOARDING' ? 'OFFBOARDING' : 'ONBOARDING')}
          >
            View {type === 'ONBOARDING' ? 'offboarding' : 'onboarding'}
          </button>
          <button
            className="talent-primary"
            onClick={() => (tab === 'plans' ? setShowPlan(true) : setShowTemplate(true))}
          >
            <Plus size={16} />
            {tab === 'plans' ? 'Create plan' : 'New template'}
          </button>
        </div>
      </header>
      <Feedback message={message} error={error} />
      <div className="lifecycle-tabs">
        <button className={tab === 'plans' ? 'active' : ''} onClick={() => setTab('plans')}>
          Active plans <span>{visiblePlans.length}</span>
        </button>
        <button className={tab === 'templates' ? 'active' : ''} onClick={() => setTab('templates')}>
          Templates <span>{visibleTemplates.length}</span>
        </button>
      </div>
      {loading ? (
        <Loading />
      ) : loadFailed ? (
        <ErrorState
          title={`${type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding'} could not be loaded`}
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      ) : tab === 'plans' ? (
        <div className="lifecycle-plan-grid">
          {visiblePlans.map((plan) => {
            const complete = plan.tasks.filter((item) => item.status === 'COMPLETE').length;
            const progress = plan.tasks.length ? Math.round((complete / plan.tasks.length) * 100) : 0;
            return (
              <article key={plan.id}>
                <header>
                  <span>
                    <ClipboardList size={19} />
                  </span>
                  <div>
                    <small>{plan.template?.name ?? 'Custom plan'}</small>
                    <h3>
                      {plan.employee.firstName} {plan.employee.lastName}
                    </h3>
                    <p>
                      {plan.employee.jobTitle} · target {new Date(plan.targetDate).toLocaleDateString()}
                    </p>
                  </div>
                  <strong>{progress}%</strong>
                </header>
                <div className="progress-track">
                  <i style={{ width: `${progress}%` }} />
                </div>
                <section>
                  {plan.tasks.map((item) => (
                    <button key={item.id} onClick={() => void task(item.id, item.status)}>
                      <span className={item.status === 'COMPLETE' ? 'complete' : ''}>
                        {item.status === 'COMPLETE' ? <Check size={14} /> : null}
                      </span>
                      <div>
                        <b>{item.title}</b>
                        <small>{item.dueAt ? new Date(item.dueAt).toLocaleDateString() : 'No due date'}</small>
                      </div>
                      <em>{pretty(item.status)}</em>
                    </button>
                  ))}
                </section>
              </article>
            );
          })}
          {!visiblePlans.length && (
            <div className="talent-empty">
              <Users size={22} />
              <b>No {type.toLowerCase()} plans yet</b>
              <span>Create one from an approved template.</span>
            </div>
          )}
        </div>
      ) : (
        <div className="template-grid">
          {visibleTemplates.map((template) => (
            <article key={template.id}>
              <header>
                <span>{template.tasks.length}</span>
                <div>
                  <small>{template.code}</small>
                  <h3>{template.name}</h3>
                </div>
                <em className={template.active ? 'active' : ''}>{template.active ? 'Active' : 'Inactive'}</em>
              </header>
              <section>
                {template.tasks.map((task) => (
                  <div key={task.id}>
                    <b>{task.offsetDays > 0 ? `+${task.offsetDays}` : task.offsetDays}d</b>
                    <span>{task.title}</span>
                  </div>
                ))}
              </section>
              <footer>
                <small>{template._count?.plans ?? 0} plans use this template</small>
                <button onClick={() => void toggle(template)}>{template.active ? 'Deactivate' : 'Activate'}</button>
                <button aria-label={`Delete ${template.name}`} onClick={() => void remove(template)}>
                  <Trash2 size={14} />
                </button>
              </footer>
            </article>
          ))}
          {!visibleTemplates.length && (
            <div className="talent-empty">
              <ClipboardList size={22} />
              <b>No reusable templates</b>
              <span>Create a clear checklist for this lifecycle.</span>
            </div>
          )}
        </div>
      )}
      {showPlan && (
        <div className="talent-modal">
          <form onSubmit={createPlan}>
            <header>
              <span>
                <ClipboardList size={21} />
              </span>
              <div>
                <small>NEW {type}</small>
                <h3>Create employee plan</h3>
                <p>Due dates are calculated automatically from the selected playbook.</p>
              </div>
              <button type="button" onClick={() => setShowPlan(false)}>
                <X size={18} />
              </button>
            </header>
            <input type="hidden" name="type" value={type} />
            <div className="talent-form-grid">
              <label className="wide">
                Employee
                <select name="employeeId" required defaultValue="">
                  <option value="" disabled>
                    Select employee
                  </option>
                  {people.map((person) => (
                    <option value={person.id} key={person.id}>
                      {person.firstName} {person.lastName} · {person.jobTitle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Target date
                <PearlDateInput
                  name="targetDate"
                  defaultValue={dateValue()}
                  ariaLabel="Choose plan target date"
                  required
                />
              </label>
              <label>
                Template
                <select name="templateId" defaultValue={visibleTemplates.find((item) => item.active)?.id ?? ''}>
                  <option value="">Default active template</option>
                  {visibleTemplates
                    .filter((item) => item.active)
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <footer>
              <button type="button" className="talent-secondary" onClick={() => setShowPlan(false)}>
                Cancel
              </button>
              <button className="talent-primary">Create plan</button>
            </footer>
          </form>
        </div>
      )}
      {showTemplate && (
        <div className="talent-modal">
          <form onSubmit={createTemplate}>
            <header>
              <span>
                <Sparkles size={21} />
              </span>
              <div>
                <small>REUSABLE PLAYBOOK</small>
                <h3>Build a lifecycle template</h3>
                <p>Use one task per line. Add an offset such as “-7 | Prepare equipment”.</p>
              </div>
              <button type="button" onClick={() => setShowTemplate(false)}>
                <X size={18} />
              </button>
            </header>
            <div className="talent-form-grid">
              <label>
                Template code
                <input name="code" placeholder="ENGINEERING_ONBOARDING" required />
              </label>
              <label>
                Lifecycle
                <select name="type" defaultValue={type}>
                  <option value="ONBOARDING">Onboarding</option>
                  <option value="OFFBOARDING">Offboarding</option>
                </select>
              </label>
              <label className="wide">
                Template name
                <input name="name" placeholder="Engineering onboarding" required />
              </label>
              <label className="wide">
                Checklist tasks
                <textarea
                  name="tasks"
                  rows={7}
                  defaultValue={
                    '-7 | Prepare equipment\n0 | Welcome orientation\n3 | Manager check-in\n30 | First-month review'
                  }
                  required
                />
              </label>
            </div>
            <footer>
              <button type="button" className="talent-secondary" onClick={() => setShowTemplate(false)}>
                Cancel
              </button>
              <button className="talent-primary">Save template</button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}
