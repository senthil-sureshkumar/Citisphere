# CitiSphere: path from prototype to a paid SaaS

Written 2026-12-19. This is a plan, ordered by what blocks what. Dates are relative to the day you start. Nothing here has been done.

## Positioning (decide first, it drives the rest)

Sell CitiSphere as **governed workforce planning and people-operations intelligence for 50 to 500 person organisations**, not as a payroll replacement. Indian payroll tools win on statutory compliance (PF, ESI, professional tax, TDS, Form 16 and 24Q). Unless CitiSphere covers those, it sits beside the customer's payroll tool, and the pitch is the plan-to-hire loop, explainable insights and role-scoped privacy.

Pricing: the current plans (about Rs 13 to 20 per employee per month) are well below the market and leave no room for support, hosting or payment fees. Test higher prices in the pilot before fixing them.

## Week 1: validate before building

- Find 2 or 3 small organisations (15 to 75 people) and offer a free pilot on a hosted evaluation workspace.
- Interview 5 HR or operations people about how they plan hiring today. Record what they pay for and what they ignore.
- Deploy a test environment from `docs/deploy/DEPLOY_JAVA.md` (needs your approval before any hosted deployment). Run its checklist.
- Resolve the schema blocker: move `apps/api/prisma` to `packages/database` so retiring `apps/api` does not delete the migrations.
- Exit test: at least one organisation agrees to load real (but non-critical) data.

## Week 2: trust and safety

- Buy a domain. Set up SPF, DKIM and DMARC so OTP and invitation email reaches inboxes. Verify the MFA email flow end to end.
- Verify S3 against a real private bucket and webhook delivery against a real receiver.
- Configure automated database backups and perform one full restore drill.
- Add error tracking, uptime alerts and a public status page.
- Run an external or peer security review of auth, tenant isolation and file access. Fix findings.

## Week 3: business basics

- Register the business and get GST registration if you will charge. Take professional advice on structure.
- Terms of Service, Privacy Policy and a data-processing agreement, reviewed by a lawyer. Map obligations under the DPDP Act. Use `docs/security/DATA_RETENTION.md` and `docs/security/PRIVACY_REVIEW.md` as inputs.
- Decide the licence. For a commercial product keep the repository private, or use a source-available licence. Show recruiters a public demo and README instead of the code.
- Set up a support inbox and a simple onboarding guide using `docs/product/USER_MANUAL.md`.

## Week 4: billing and self-serve

- Open a payment gateway account (Razorpay for INR; this needs your approval because it is a paid account). Start in test mode.
- Build subscription state against the existing `Subscription` records: checkout, webhook confirmation, GST invoices, failed-payment handling, cancellation.
- Replace "request access" with a self-serve trial that creates an organisation and sends the HR administrator invitation.
- Add a billing page for the organisation administrator. Test every state with the gateway's test cards.

## Launch gate

Do not take real customer data until all of these are true:

1. `pnpm verify:all` passes on the release commit and the hosted checklist in `DEPLOY_JAVA.md` passes.
2. A restore drill has been run successfully.
3. Email deliverability is confirmed on the real domain.
4. Legal documents are in place and linked from the sign-up flow.
5. At least one pilot organisation has used it for two weeks without a data or access incident.

## Risks to watch

- Solo-operator risk: one person owns support, security and billing. Keep scope small.
- Statutory payroll gap: a customer who expects PF and TDS filing will churn.
- Free-tier hosting sleeps when idle, which hurts first impressions in a demo.
- Never describe unverified items (S3, MFA email, webhooks) as working until they are checked.
