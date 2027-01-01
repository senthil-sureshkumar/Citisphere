'use client';

import { Archive, BriefcaseBusiness, CheckCircle2, RefreshCw, Send, ShieldCheck, XCircle } from 'lucide-react';
import { StatusBadge, formatStatus } from '../../ui-foundation';
import { type Plan, type PlanOptions, type PlanTrace, ownerName, signed, outcomeLabels } from './model';
import type { LucideIcon } from 'lucide-react';
import { PearlDateInput } from '../shared/pearl-controls';
import { formatDateTime, shortDate } from '../shared/format';

export type SummaryRow = {
  label: string;
  value: string | number;
  note: string;
  icon: LucideIcon;
  tone?: 'positive' | 'negative' | 'neutral';
};

export type PlanPermissions = {
  canManagePlans: boolean;
  canDecide: boolean;
  canCreateRecruitmentDemand: boolean;
  onOpenDemand?: (demandId: string) => void;
};

export type PlanActions = {
  updatePlan: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  transition: (action: 'submit' | 'approve' | 'reject' | 'archive', reason?: string) => void | Promise<void>;
  decide: (event: React.FormEvent<HTMLFormElement>, action: 'approve' | 'reject') => void | Promise<void>;
  createRecruitmentDemand: () => void | Promise<void>;
};

export function PlanDetail({
  selected,
  trace,
  traceFailed,
  options,
  actions,
  summaryRows,
  permissions,
}: {
  summaryRows: SummaryRow[];
  permissions: PlanPermissions;
  selected: Plan;
  trace: PlanTrace | null;
  traceFailed: boolean;
  options: PlanOptions | null;
  actions: PlanActions;
}) {
  const { updatePlan, transition, decide, createRecruitmentDemand } = actions;
  const { canManagePlans, canDecide, canCreateRecruitmentDemand, onOpenDemand } = permissions;
  return (
    <div className="scenario-detail workforce-plan-detail">
      <header>
        <div>
          <div className="planning-status-row">
            <StatusBadge status={selected.status} />
            <span>{selected.approvalState.replaceAll('_', ' ')}</span>
          </div>
          <h3>{selected.name}</h3>
          <p>{selected.description || 'No additional planning context recorded.'}</p>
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
      <section className="plan-governance-summary">
        <div>
          <small>Planning period</small>
          <b>
            {shortDate(selected.planningPeriodStart)} to {shortDate(selected.planningPeriodEnd)}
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
                {formatStatus(selected.recruitmentDemand.status)} · {selected.recruitmentDemand.requiredHeadcount}{' '}
                required
              </b>
              <p>Linked {formatDateTime(selected.recruitmentDemand.createdAt)}</p>
              {selected.recruitmentDemand.jobOpening && (
                <p>
                  Job opening: {selected.recruitmentDemand.jobOpening.title} ·{' '}
                  {selected.recruitmentDemand.jobOpening.headcount} positions ·{' '}
                  {formatStatus(selected.recruitmentDemand.jobOpening.status)}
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

      {canManagePlans && (selected.status === 'DRAFT' || selected.status === 'REJECTED') && (
        <details className="scenario-create-disclosure scenario-version-disclosure">
          <summary>
            <RefreshCw size={16} />
            <span>
              <b>Edit draft plan</b>
              <small>Update the formal proposal before submission</small>
            </span>
          </summary>
          <form key={selected.id} className="live-form live-form-grid scenario-version-form" onSubmit={updatePlan}>
            <label>
              Plan name
              <input name="name" defaultValue={selected.name} required maxLength={120} />
            </label>
            <label>
              Period start
              <PearlDateInput
                name="planningPeriodStart"
                ariaLabel="Period start"
                defaultValue={shortDate(selected.planningPeriodStart)}
                min={selected.baselineDate.slice(0, 10)}
                required
              />
            </label>
            <label>
              Period end
              <PearlDateInput
                name="planningPeriodEnd"
                ariaLabel="Period end"
                defaultValue={shortDate(selected.planningPeriodEnd)}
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
        </details>
      )}

      <div className="plan-workflow-actions">
        {canManagePlans && selected.status === 'DRAFT' && (
          <button className="button small" onClick={() => void transition('submit')}>
            <Send size={16} /> Submit for approval
          </button>
        )}
        {selected.status === 'SUBMITTED' && !canDecide && (
          <div className="planning-permission-note">
            <ShieldCheck size={17} />
            <span>
              <b>Awaiting Executive decision</b>
              <small>HR can prepare and submit this plan, but cannot approve or reject it.</small>
            </span>
          </div>
        )}
        {canDecide && selected.status === 'SUBMITTED' && (
          <>
            {selected.decisionEligibility?.reason && (
              <div className="planning-permission-note">
                <ShieldCheck size={17} />
                <span>
                  <b>Independent approval required</b>
                  <small>{selected.decisionEligibility.reason}</small>
                </span>
              </div>
            )}
            {selected.decisionEligibility?.canApprove !== false && (
              <form onSubmit={(event) => void decide(event, 'approve')}>
                <input
                  name="reason"
                  aria-label="Approval evidence"
                  maxLength={500}
                  required
                  placeholder="Approval evidence"
                />
                <button className="button small">
                  <CheckCircle2 size={16} /> Approve
                </button>
              </form>
            )}
            {selected.decisionEligibility?.canReject !== false && (
              <form onSubmit={(event) => void decide(event, 'reject')}>
                <input
                  name="reason"
                  aria-label="Required revision"
                  maxLength={500}
                  required
                  placeholder="Required revision"
                />
                <button className="button small">
                  <XCircle size={16} /> Reject
                </button>
              </form>
            )}
          </>
        )}
        {selected.status !== 'ARCHIVED' && (
          <button className="button small secondary" onClick={() => void transition('archive')}>
            <Archive size={16} /> Archive
          </button>
        )}
      </div>

      <section className="scenario-explanation decision-trace" aria-label="Decision trace">
        <h4>Decision trace</h4>
        {traceFailed && <p role="alert">The decision trace could not be loaded. Refresh to try again.</p>}
        {trace && (
          <>
            <ol className="decision-trace-steps">
              <li>
                <b>Evidence</b>
                <span>
                  Baseline {trace.evidence.baselineHeadcount} on {trace.evidence.baselineDate.slice(0, 10)}.{' '}
                  {trace.evidence.insights.length
                    ? trace.evidence.insights
                        .map((insight) => `${insight.type.replaceAll('_', ' ')} (${formatStatus(insight.status)})`)
                        .join(', ')
                    : trace.evidence.unlinkedReason}
                </span>
              </li>
              <li>
                <b>Scenario</b>
                <span>
                  {trace.scenario
                    ? `${trace.scenario.name}, version ${trace.scenario.version}`
                    : 'No scenario selected'}
                </span>
              </li>
              <li>
                <b>Decision</b>
                <span>
                  {trace.decision.decidedAt
                    ? `${trace.decision.approvalState} by ${trace.decision.decidedBy ?? 'unknown'} on ${trace.decision.decidedAt.slice(0, 10)}${trace.decision.reason ? `: ${trace.decision.reason}` : ''}`
                    : 'Not yet decided'}
                </span>
              </li>
              <li>
                <b>Recruitment demand</b>
                <span>
                  {trace.demand
                    ? `${trace.demand.requiredHeadcount} required, ${trace.demand.status.toLowerCase()}`
                    : 'Not created'}
                  {trace.opening ? `. Opening: ${trace.opening.title} (${trace.opening.status.toLowerCase()})` : ''}
                </span>
              </li>
              <li>
                <b>Hiring</b>
                <span>
                  {trace.hiring.filled} of {trace.hiring.plannedHires} filled, {trace.hiring.reservedByOffers} reserved
                  by offers
                  {trace.hiring.daysFromDecisionToLastHire !== null
                    ? `, ${trace.hiring.daysFromDecisionToLastHire} days from decision to latest hire`
                    : ''}
                </span>
              </li>
            </ol>
            <table className="decision-trace-outcome">
              <caption>
                Outcome: {outcomeLabels[trace.outcome.status]}
                {trace.outcome.reviewDue ? ' (outcome review due)' : ''}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Baseline</th>
                  <th scope="col">Target</th>
                  <th scope="col">Actual on {trace.outcome.measuredOn}</th>
                  <th scope="col">Remaining gap</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{trace.outcome.baselineHeadcount}</td>
                  <td>{trace.outcome.targetHeadcount}</td>
                  <td>{trace.outcome.actualHeadcount ?? 'Unknown'}</td>
                  <td>{trace.outcome.remainingGap === null ? 'Unknown' : signed(trace.outcome.remainingGap)}</td>
                </tr>
              </tbody>
            </table>
            <p className="decision-trace-note">{trace.outcome.explanation}</p>
          </>
        )}
      </section>

      <section className="scenario-explanation">
        <h4>Audit history</h4>
        {selected.auditHistory?.map((entry) => (
          <p key={entry.id}>
            <b>{entry.action.replaceAll('_', ' ')}</b> · {entry.actor?.email ?? 'System'} ·{' '}
            {formatDateTime(entry.createdAt)}
            {entry.reason ? ` · ${entry.reason}` : ''}
          </p>
        ))}
        {!selected.auditHistory?.length && <p>No audit events recorded.</p>}
        <small>
          This plan supports human workforce decisions. Recruitment demand does not create candidates, job openings, or
          employment decisions.
        </small>
      </section>
    </div>
  );
}
