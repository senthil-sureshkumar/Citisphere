import Link from 'next/link';
import { routeForView } from '../feature-registry';
import { DataConfidence } from './data-confidence';
import type { Loaded, PlanRow, Responsibility } from './hr-overview-data';

const classicHref = (view: string) => `/#workspace/hr/${routeForView(view)}`;

/**
 * Where the open applications are. The three named stages are counted by the API; everything else is the difference
 * from the total, so the segments always add up to the applications actually in the pipeline.
 */
export function HiringPipeline({
  responsibility,
  showLink = true,
}: {
  responsibility: Responsibility;
  /** False on the Hiring page itself, where the link would point at the current page. */
  showLink?: boolean;
}) {
  const { applications, screening, interviews, offers, openRoles } = responsibility;
  const other = Math.max(0, applications - screening - interviews - offers);
  const segments = [
    { key: 'screening', label: 'Screening', count: screening },
    { key: 'interviews', label: 'Interviews', count: interviews },
    { key: 'offers', label: 'Offers', count: offers },
    { key: 'other', label: 'Other stages', count: other },
  ];
  const summary = segments.map((segment) => `${segment.count} ${segment.label.toLowerCase()}`).join(', ');
  return (
    <section className="cl-pipeline" aria-labelledby="pipeline-title">
      <header>
        <h2 id="pipeline-title">Hiring pipeline</h2>
        <p>
          {openRoles} open {openRoles === 1 ? 'role' : 'roles'} · {applications}{' '}
          {applications === 1 ? 'application' : 'applications'}
        </p>
      </header>
      {applications === 0 ? (
        <p className="cl-pipeline-empty">No applications are in the pipeline.</p>
      ) : (
        <div className="cl-pipeline-bar" role="img" aria-label={`${applications} applications: ${summary}`}>
          {segments
            .filter((segment) => segment.count > 0)
            .map((segment) => (
              <span key={segment.key} data-stage={segment.key} style={{ flexGrow: segment.count }} />
            ))}
        </div>
      )}
      <dl className="cl-pipeline-legend">
        {segments.map((segment) => (
          <div key={segment.key} data-stage={segment.key}>
            <dt>{segment.label}</dt>
            <dd>{segment.count}</dd>
          </div>
        ))}
      </dl>
      {showLink ? (
        <p>
          <Link href="/app/hiring">Open hiring</Link>
        </p>
      ) : null}
    </section>
  );
}

/**
 * Attendance is only a rate when there are records to measure. With none recorded today the honest answer is
 * "no records", not 0%.
 */
export function AttendanceToday({ responsibility }: { responsibility: Responsibility }) {
  const { people, attendanceRecordedToday: recorded, onLeaveToday: onLeave } = responsibility;
  const accountedFor = recorded + onLeave;
  return (
    <section className="cl-attendance" aria-labelledby="attendance-title">
      <header>
        <h2 id="attendance-title">Attendance today</h2>
        {accountedFor === 0 ? <DataConfidence state="unavailable" detail="nothing recorded yet" /> : null}
      </header>
      {people === 0 ? (
        <p>No employees in scope.</p>
      ) : accountedFor === 0 ? (
        <p data-testid="attendance-empty">
          <strong>No records today.</strong> No attendance has been recorded for the {people} active employees, and
          nobody is on approved leave.
        </p>
      ) : (
        <dl className="cl-attendance-figures">
          <div>
            <dt>Recorded</dt>
            <dd>{recorded}</dd>
          </div>
          <div>
            <dt>On leave</dt>
            <dd>{onLeave}</dd>
          </div>
          <div>
            <dt>No record</dt>
            <dd>{Math.max(0, people - accountedFor)}</dd>
          </div>
        </dl>
      )}
      <p>
        <a href={classicHref('Attendance & Leave')}>Review attendance</a>
      </p>
    </section>
  );
}

const planTone: Record<string, string> = { APPROVED: 'is-ok', SUBMITTED: 'is-info', REJECTED: 'is-bad' };
const planLabel = (status: string) => status[0] + status.slice(1).toLowerCase();
const SHOWN_PLANS = 3;

/** The decision journey, introduced, with the workforce plans a person can open it from. */
export function DecisionActivity({ plans }: { plans: Loaded<PlanRow[]> }) {
  return (
    <section className="cl-activity" aria-labelledby="decisions-title">
      <div className="cl-activity-intro">
        <h2 id="decisions-title">Every decision, traceable.</h2>
        <p>Each workforce plan keeps its evidence, approval, hiring and measured result together in one thread.</p>
        <Link className="cl-button" href="/app/decisions">
          Open workforce plans
        </Link>
      </div>
      <div className="cl-activity-list">
        <h3>Workforce plans</h3>
        {plans.status === 'failed' ? (
          <p>Workforce plans could not be loaded.</p>
        ) : plans.value.length === 0 ? (
          <p>No workforce plans yet.</p>
        ) : (
          <ul>
            {plans.value.slice(0, SHOWN_PLANS).map((plan) => (
              <li key={plan.id}>
                <Link href={`/app/decisions/plans/${plan.id}`}>
                  <span>{plan.name}</span>
                  <span className={`cl-badge ${planTone[plan.status] ?? ''}`}>{planLabel(plan.status)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
