'use client';

import { CheckCircle2 } from 'lucide-react';
import { WorkflowHeading as Heading, WorkflowLoading as Loading } from '../shared/workflow-ui';
import { EmailVerificationCard } from './email-verification-card';
import { MfaCard } from './mfa-card';
import { PasswordCard } from './password-card';
import { SessionsCard } from './sessions-card';
import { useAccountSecurity } from './use-account-security';

export function AccountSecurityPage() {
  const g = useAccountSecurity();
  const { loaded, loading, message, failed, load } = g;
  if (!loaded)
    return (
      <section className="page-surface connected-page security-page">
        <Heading
          eyebrow="Account protection"
          title="Security"
          copy="Protect your password, require an email verification code and review every signed-in device."
        />
        {loading ? (
          <Loading />
        ) : (
          <div className="security-notice error" role="alert">
            <span>{message || 'Account security details could not be loaded.'}</span>
            <button className="button small" type="button" onClick={() => void load()}>
              Try again
            </button>
          </div>
        )}
      </section>
    );
  return (
    <section className="page-surface connected-page security-page">
      <Heading
        eyebrow="Account protection"
        title="Security"
        copy="Protect your password, require an email verification code and review every signed-in device."
      />
      {message && (
        <div className={failed ? 'security-notice error' : 'security-notice'}>
          {failed ? null : <CheckCircle2 size={17} />}
          <span>{message}</span>
        </div>
      )}
      <div className="security-grid">
        <div className="security-stack">
          <EmailVerificationCard g={g} />
          <MfaCard g={g} />
          <PasswordCard g={g} />
        </div>
        <SessionsCard g={g} />
      </div>
    </section>
  );
}
