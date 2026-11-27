import Link from 'next/link';
import type { Loaded, PlanRow } from './hr-overview-data';
import { Card, StatusChip } from './ui';

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

function Eligibility({ plan }: { plan: PlanRow }) {
  const eligibility = plan.decisionEligibility;
  if (!eligibility) return <StatusChip tone="info">Waiting for a decision</StatusChip>;
  if (eligibility.canApprove) return <StatusChip tone="ok">Ready for your decision</StatusChip>;
  return <StatusChip tone="warn">You cannot approve this</StatusChip>;
}

/**
 * The plans submitted for a decision, one line each, so the person knows which to open first. Whether they may decide
 * a plan is what the API reported for them (a plan's proposer cannot approve it); nothing here works it out.
 */
export function PlansWaiting({ plans }: { plans: Loaded<PlanRow[]> }) {
  if (plans.status !== 'ready') return null;
  const waiting = plans.value.filter((plan) => plan.status === 'SUBMITTED');
  // Plans this person can decide come first.
  waiting.sort(
    (a, b) => Number(b.decisionEligibility?.canApprove ?? false) - Number(a.decisionEligibility?.canApprove ?? false),
  );
  return (
    <Card>
      <section aria-labelledby="waiting-title">
        <h2 id="waiting-title">Waiting for a decision</h2>
        {waiting.length === 0 ? (
          <p>No plan is waiting for a decision.</p>
        ) : (
          <ul className="cl-plan-list">
            {waiting.map((plan) => (
              <li key={plan.id}>
                <Link className="cl-plan-card" href={`/app/decisions/plans/${plan.id}`}>
                  <span className="cl-plan-main">
                    <strong>{plan.name}</strong>
                    <span>
                      {plan.department?.name ?? 'Organization'}
                      {plan.decisionEligibility &&
                      !plan.decisionEligibility.canApprove &&
                      plan.decisionEligibility.reason
                        ? ` · ${plan.decisionEligibility.reason}`
                        : ''}
                    </span>
                  </span>
                  {plan.workforceGap === undefined ? null : (
                    <span className="cl-plan-gap">
                      <b>{signed(plan.workforceGap)}</b>
                      <small>gap</small>
                    </span>
                  )}
                  <Eligibility plan={plan} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}
