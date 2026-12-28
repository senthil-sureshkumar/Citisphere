'use client';

import { CheckCircle2 } from 'lucide-react';
import { AppButton, FeedbackSurface, Input, Modal, Select, Textarea, FormField } from '../../ui-foundation';
import { formatRupees, perMonth, PLAN_CODES, plans, type BillingPeriod, type PlanName } from './plans';
import { useAccessRequest } from './use-access-request';

const SIZES = ['1-50', '51-200', '201-1000', '1000+'];

/** The API has no billing field yet, so the preferred billing period travels at the start of the message. */
function billingNote(period: BillingPeriod | undefined, message?: string) {
  const text = (message ?? '').trim();
  const note = period ? `Billing preference: ${period}.` : '';
  return [note, text].filter(Boolean).join(' ').slice(0, 1000) || undefined;
}

export function RequestAccessDialog({
  open,
  plan,
  period = 'Monthly',
  onClose,
}: {
  open: boolean;
  plan?: PlanName;
  period?: BillingPeriod;
  onClose: () => void;
}) {
  const { status, error, submit, reset } = useAccessRequest();
  const selectedPlan = plan ? plans.find((item) => item.name === plan) : undefined;
  const close = () => {
    reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      title={status === 'sent' ? 'Request received' : 'Request access'}
      description={
        status === 'sent'
          ? undefined
          : 'Tell us about your team. CitiSphere sets up approved evaluation workspaces; no payment is taken here.'
      }
      onClose={close}
    >
      {status === 'sent' ? (
        <div className="request-access-done" role="status">
          <CheckCircle2 size={28} />
          <p>
            Thanks. We will review your request and write to the work email you gave. If you already have a workspace,
            sign in instead.
          </p>
          <AppButton onClick={close}>Close</AppButton>
        </div>
      ) : (
        <form
          className="request-access-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
            void submit({
              fullName: data.fullName,
              workEmail: data.workEmail,
              companyName: data.companyName,
              companySize: data.companySize,
              planInterest: data.planInterest || undefined,
              message: billingNote(selectedPlan ? period : undefined, data.message),
              website: data.website || undefined,
            });
          }}
        >
          <FeedbackSurface message={error} tone="error" />
          {selectedPlan && (
            <div className="request-access-plan" aria-label={`Selected plan: ${selectedPlan.name}`}>
              <div>
                <b>{selectedPlan.name}</b>
                <small>
                  {selectedPlan.people} · {period} billing
                </small>
              </div>
              <span>
                {selectedPlan.prices[period]}
                {selectedPlan.name !== 'Enterprise' && <small> total</small>}
                {perMonth(selectedPlan, period) !== null && period !== 'Monthly' && (
                  <small className="request-access-permonth">
                    {formatRupees(perMonth(selectedPlan, period)!)} / month
                  </small>
                )}
              </span>
            </div>
          )}
          <div className="request-access-row">
            <FormField label="Full name" required>
              <Input name="fullName" autoComplete="name" maxLength={120} required />
            </FormField>
            <FormField label="Work email" required>
              <Input name="workEmail" type="email" autoComplete="email" maxLength={254} required />
            </FormField>
          </div>
          <div className="request-access-row">
            <FormField label="Company" required>
              <Input name="companyName" autoComplete="organization" maxLength={160} required />
            </FormField>
            <FormField label="Company size" required>
              <Select name="companySize" defaultValue="51-200" required>
                {SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size} people
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField label="Plan you are considering">
            <Select name="planInterest" defaultValue={plan ? PLAN_CODES[plan] : 'NOT_SURE'}>
              <option value="NOT_SURE">Not sure yet</option>
              {(Object.keys(PLAN_CODES) as PlanName[]).map((name) => (
                <option key={name} value={PLAN_CODES[name]}>
                  {name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Anything we should know?" helper="Optional, up to 1,000 characters.">
            <Textarea name="message" rows={3} maxLength={1000} />
          </FormField>
          <div className="request-access-trap" aria-hidden="true">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <ol className="request-access-steps" aria-label="What happens next">
            <li>
              <b>1</b> You send this request
            </li>
            <li>
              <b>2</b> We review it and write to you
            </li>
            <li>
              <b>3</b> You get a workspace invitation
            </li>
          </ol>
          <footer>
            <AppButton type="button" variant="ghost" onClick={close}>
              Cancel
            </AppButton>
            <AppButton type="submit" loading={status === 'sending'} loadingLabel="Sending…">
              Send request
            </AppButton>
          </footer>
        </form>
      )}
    </Modal>
  );
}
