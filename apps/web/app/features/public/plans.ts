export type BillingPeriod = 'Monthly' | '6 Months' | 'Yearly';
export const BILLING_PERIODS: BillingPeriod[] = ['Monthly', '6 Months', 'Yearly'];

export const plans = [
  {
    name: 'Team',
    people: 'Up to 25',
    prices: { Monthly: '₹499', '6 Months': '₹2,699', Yearly: '₹4,999' },
    copy: 'Core workforce management for small teams.',
    features: ['Employee profiles and directory', 'Organization structure', 'Leave management', 'Core reports'],
  },
  {
    name: 'Starter',
    people: 'Up to 75',
    prices: { Monthly: '₹999', '6 Months': '₹5,499', Yearly: '₹9,999' },
    copy: 'Connected people operations for growing organizations.',
    features: ['Everything in Team', 'Goals and performance', 'Learning and engagement', 'Workforce analytics'],
  },
  {
    name: 'Professional',
    people: 'Up to 500',
    prices: { Monthly: '₹2,499', '6 Months': '₹13,499', Yearly: '₹24,999' },
    copy: 'Workforce intelligence and governed planning for established teams.',
    features: [
      'Everything in Starter',
      'Executive workspace',
      'Explainable workforce insights',
      'Scenarios and workforce plans',
    ],
  },
  {
    name: 'Enterprise',
    people: '500+ employees',
    prices: { Monthly: 'Custom', '6 Months': 'Custom', Yearly: 'Contact Sales' },
    copy: 'Configuration and controls for complex organizations.',
    features: [
      'Everything in Professional',
      'Organization and department scope',
      'Extended auditability',
      'Assisted organization setup',
    ],
  },
] as const;

export type PlanName = (typeof plans)[number]['name'];
/** Codes the API stores in an access request's plan interest. */
export const PLAN_CODES: Record<PlanName, 'TEAM' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE'> = {
  Team: 'TEAM',
  Starter: 'STARTER',
  Professional: 'PROFESSIONAL',
  Enterprise: 'ENTERPRISE',
};
