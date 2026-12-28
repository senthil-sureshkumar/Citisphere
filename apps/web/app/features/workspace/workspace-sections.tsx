'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BriefcaseBusiness, Plus, RefreshCw, X } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import { WorkflowEmpty, WorkflowLoading, WorkflowNotice } from '../shared/workflow-ui';
import { formatDateTime } from '../shared/format';

export type WorkspaceTab = {
  id: string;
  label: string;
  content: ReactNode;
};

export function WorkspaceSectionTabs({
  label,
  tabs,
  initialTab,
  className,
}: {
  label: string;
  tabs: WorkspaceTab[];
  initialTab?: string;
  className?: string;
}) {
  const [activeTab, setActiveTab] = useState(initialTab ?? tabs[0]?.id ?? '');
  const selected = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  useEffect(() => {
    if (initialTab && tabs.some((tab) => tab.id === initialTab)) setActiveTab(initialTab);
  }, [initialTab, tabs]);

  if (!selected) return null;

  return (
    <section className={`workspace-section-tabs${className ? ` ${className}` : ''}`} aria-label={label}>
      <div className="workspace-tab-list" role="tablist" aria-label={`${label} sections`}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === selected.id}
            aria-controls={`${tab.id}-panel`}
            className={tab.id === selected.id ? 'active' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div id={`${selected.id}-panel`} className="workspace-tab-panel" role="tabpanel">
        {selected.content}
      </div>
    </section>
  );
}

type RecruitmentDemand = {
  id: string;
  workforcePlanId: string;
  requiredHeadcount: number;
  status: string;
  createdAt: string;
  department?: { id: string; name: string } | null;
  workforcePlan?: {
    name: string;
    status: string;
    planningPeriodStart: string;
    planningPeriodEnd: string;
  } | null;
  jobOpening?: { id: string; title: string; headcount: number; status: string; createdAt: string } | null;
};

type Department = { id: string; name: string };

export function RecruitmentDemandPage({ canCreateJobOpening = false }: { canCreateJobOpening?: boolean }) {
  const [demands, setDemands] = useState<RecruitmentDemand[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDemand, setSelectedDemand] = useState<RecruitmentDemand | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [demandRows, departmentRows] = await Promise.all([
        apiGet<RecruitmentDemand[]>('/recruitment/demands'),
        canCreateJobOpening ? apiGet<Department[]>('/organization/departments') : Promise.resolve([]),
      ]);
      setDemands(demandRows);
      setDepartments(departmentRows);
      setLoadFailed(false);
      setMessage('');
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load recruitment demand');
    } finally {
      setLoading(false);
    }
  }, [canCreateJobOpening]);

  useEffect(() => {
    void load();
  }, [load]);

  const openHeadcount = useMemo(
    () =>
      demands.filter((demand) => demand.status === 'OPEN').reduce((sum, demand) => sum + demand.requiredHeadcount, 0),
    [demands],
  );

  async function createJobOpening(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDemand) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSaving(true);
    try {
      await apiRequest('/recruitment/jobs', {
        method: 'POST',
        body: JSON.stringify({
          recruitmentDemandId: selectedDemand.id,
          departmentId: selectedDemand.department?.id ?? (String(formData.get('departmentId') || '') || undefined),
          headcount: selectedDemand.requiredHeadcount,
          title: String(formData.get('title') || ''),
          description: String(formData.get('description') || ''),
          location: String(formData.get('location') || ''),
          employmentType: String(formData.get('employmentType') || ''),
          status: String(formData.get('status') || 'DRAFT'),
        }),
      });
      setSelectedDemand(null);
      await load();
      setMessage('Job opening created and linked to the approved recruitment demand.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create the job opening');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="page-surface connected-page recruitment-demand-page">
      <header className="page-title">
        <div>
          <p className="panel-kicker">Approved plan linkage</p>
          <h2>Approved Recruitment Demand</h2>
          <p>Review workforce demand created by HR from approved plans within your authorized scope.</p>
        </div>
        <button type="button" className="secondary-action" onClick={() => void load()}>
          <RefreshCw size={16} /> Refresh
        </button>
      </header>
      <WorkflowNotice text={message} />
      {loading ? (
        <WorkflowLoading />
      ) : loadFailed ? (
        <div className="connected-empty" role="alert">
          <BriefcaseBusiness size={22} />
          <b>Recruitment demand could not be loaded</b>
          <span>Retry to restore demand records inside your authorized scope.</span>
          <button type="button" className="button small" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : demands.length ? (
        <>
          <div className="demand-summary">
            <span>Open demand</span>
            <strong>{openHeadcount}</strong>
            <small>
              required positions across {demands.filter((demand) => demand.status === 'OPEN').length} records
            </small>
          </div>
          <div className="recruitment-demand-list">
            {demands.map((demand) => (
              <article key={demand.id}>
                <span className="demand-icon">
                  <BriefcaseBusiness size={18} />
                </span>
                <div>
                  <b>{demand.workforcePlan?.name ?? 'Approved workforce plan'}</b>
                  <small>{demand.department?.name ?? 'Organization-wide demand'}</small>
                  {demand.jobOpening && (
                    <small>
                      Linked opening: {demand.jobOpening.title} · {demand.jobOpening.status.replaceAll('_', ' ')}
                    </small>
                  )}
                </div>
                <strong>{demand.requiredHeadcount} required</strong>
                <em>{demand.status.replaceAll('_', ' ')}</em>
                <time>{formatDateTime(demand.createdAt)}</time>
                {canCreateJobOpening && demand.status === 'OPEN' && !demand.jobOpening && (
                  <button type="button" className="button primary small" onClick={() => setSelectedDemand(demand)}>
                    <Plus size={15} /> Create Job Opening
                  </button>
                )}
              </article>
            ))}
          </div>
        </>
      ) : (
        <WorkflowEmpty label="No recruitment demand has been linked in this scope" />
      )}
      {selectedDemand &&
        createPortal(
          <div className="demand-modal" role="dialog" aria-modal="true" aria-labelledby="create-opening-title">
            <form className="demand-opening-form" onSubmit={createJobOpening}>
              <header>
                <div>
                  <p className="panel-kicker">Human-confirmed recruitment handoff</p>
                  <h3 id="create-opening-title">Create Job Opening</h3>
                  <p>Review the approved planning context, then supply every recruitment field before creation.</p>
                </div>
                <button
                  type="button"
                  className="button icon ghost"
                  onClick={() => setSelectedDemand(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </header>

              <dl className="demand-context">
                <div>
                  <dt>Workforce plan</dt>
                  <dd>{selectedDemand.workforcePlan?.name ?? 'Approved workforce plan'}</dd>
                </div>
                <div>
                  <dt>Planning period</dt>
                  <dd>
                    {selectedDemand.workforcePlan
                      ? `${selectedDemand.workforcePlan.planningPeriodStart.slice(0, 10)} to ${selectedDemand.workforcePlan.planningPeriodEnd.slice(0, 10)}`
                      : 'Not available'}
                  </dd>
                </div>
                <div>
                  <dt>Required headcount</dt>
                  <dd>{selectedDemand.requiredHeadcount}</dd>
                </div>
              </dl>

              <div className="demand-form-grid">
                <label>
                  Department
                  {selectedDemand.department ? (
                    <>
                      <input value={selectedDemand.department.name} readOnly />
                    </>
                  ) : (
                    <select name="departmentId" defaultValue="">
                      <option value="">Organization-wide / assign later</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                <label>
                  Positions
                  <input value={selectedDemand.requiredHeadcount} readOnly aria-label="Approved required headcount" />
                </label>
                <label className="wide">
                  Job title
                  <input name="title" maxLength={120} required />
                </label>
                <label className="wide">
                  Description
                  <textarea name="description" rows={5} maxLength={2000} required />
                </label>
                <label>
                  Employment type
                  <select name="employmentType" defaultValue="" required>
                    <option value="" disabled>
                      Select type
                    </option>
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                  </select>
                </label>
                <label>
                  Location
                  <input name="location" maxLength={120} required />
                </label>
                <label>
                  Initial status
                  <select name="status" defaultValue="DRAFT" required>
                    <option value="DRAFT">Draft</option>
                    <option value="OPEN">Open</option>
                  </select>
                </label>
              </div>

              <footer>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setSelectedDemand(null)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="button primary" disabled={saving}>
                  {saving ? 'Creating…' : 'Confirm and create opening'}
                </button>
              </footer>
            </form>
          </div>,
          document.body,
        )}
    </section>
  );
}
