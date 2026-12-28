'use client';

import { useState } from 'react';
import { Building2, Check } from 'lucide-react';
import {
  BILLING_PERIODS,
  formatRupees,
  perMonth,
  plans,
  savingPercent,
  type BillingPeriod,
  type PlanName,
} from './plans';

export function PricingSection({
  onRequestAccess,
}: {
  onRequestAccess: (plan: PlanName, period: BillingPeriod) => void;
}) {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>('Monthly');
  return (
    <section id="pricing" className="section public-pricing">
      <header className="platform-heading">
        <div>
          <p className="eyebrow">Plans built around how teams grow</p>
          <h2>Core HR for everyone. Intelligence when you need it.</h2>
        </div>
        <p className="section-lead">
          Start with a governed people foundation and add deeper workforce intelligence, planning and scope controls as
          your organization grows.
        </p>
      </header>
      <div className="billing-toggle" aria-label="Billing period">
        {BILLING_PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            className={billingPeriod === period ? 'active' : ''}
            onClick={() => setBillingPeriod(period)}
          >
            {period}
            {period === 'Yearly' && <span>Best value</span>}
          </button>
        ))}
      </div>
      <div className="pricing-grid four-plans landing-pricing-grid">
        {plans.map((plan) => (
          <article key={plan.name} className={plan.name === 'Professional' ? 'featured' : ''}>
            {plan.name === 'Professional' && <em>Most popular</em>}
            <span className="plan-icon">
              <Building2 size={21} />
            </span>
            <h3>{plan.name}</h3>
            <small className="plan-people">{plan.people}</small>
            <p>{plan.copy}</p>
            <strong>
              {plan.prices[billingPeriod]}
              {plan.name !== 'Enterprise' && <small> total</small>}
            </strong>
            <span className="plan-period">
              {billingPeriod} billing
              {perMonth(plan, billingPeriod) !== null && billingPeriod !== 'Monthly' && (
                <> · {formatRupees(perMonth(plan, billingPeriod)!)} / month</>
              )}
            </span>
            {savingPercent(plan, billingPeriod) > 0 && (
              <span className="plan-saving">Save {savingPercent(plan, billingPeriod)}% vs monthly</span>
            )}
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check size={15} /> {feature}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="button"
              onClick={() => onRequestAccess(plan.name, billingPeriod)}
              aria-label={`Request access to the ${plan.name} plan, ${billingPeriod} billing`}
            >
              Request access
            </button>
          </article>
        ))}
      </div>
      <p className="pricing-access-note">
        Selecting a plan sends an access request; no payment is taken here. CitiSphere administration provisions
        approved evaluation workspaces and invites the initial organization administrator.
      </p>
    </section>
  );
}
