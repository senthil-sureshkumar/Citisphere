'use client';

import { CheckCircle2 } from 'lucide-react';
import { AppButton, FeedbackSurface, Input, Modal, Select, Textarea, FormField } from '../../ui-foundation';
import { PLAN_CODES, type PlanName } from './plans';
import { useAccessRequest } from './use-access-request';

const SIZES = ['1-50', '51-200', '201-1000', '1000+'];

export function RequestAccessDialog({ open, plan, onClose }: { open: boolean; plan?: PlanName; onClose: () => void }) {
  const { status, error, submit, reset } = useAccessRequest();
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
              message: data.message || undefined,
              website: data.website || undefined,
            });
          }}
        >
          <FeedbackSurface message={error} tone="error" />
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
