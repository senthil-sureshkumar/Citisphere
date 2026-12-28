'use client';

import { ShieldCheck } from 'lucide-react';
import { maskEmail, OtpVerification } from '../auth/otp-verification';
import type { AccountSecurityState } from './use-account-security';
import { formatDateTime } from '../shared/format';

export function EmailVerificationCard({ g }: { g: AccountSecurityState }) {
  const {
    securityStatus,
    email,
    emailChallenge,
    otpStatus,
    message,
    requestEmailVerification,
    verifyEmail,
    resendEmailVerification,
  } = g;
  return (
    <section className="security-card email-verification-card">
      <header>
        <span>
          <ShieldCheck size={20} />
        </span>
        <div>
          <h3>Email verification</h3>
          <p>{email ? maskEmail(email) : 'Your signed-in work email'}</p>
        </div>
        <strong className={securityStatus.emailVerifiedAt ? 'healthy' : ''}>
          {securityStatus.emailVerifiedAt ? 'VERIFIED' : 'NOT VERIFIED'}
        </strong>
      </header>
      {securityStatus.emailVerifiedAt ? (
        <p>
          Verified {formatDateTime(securityStatus.emailVerifiedAt)}. Verification codes are sent only for
          security-sensitive account flows.
        </p>
      ) : emailChallenge ? (
        <OtpVerification
          description={`Enter the code sent to ${maskEmail(email)}.`}
          status={otpStatus}
          message={message}
          expiresAt={emailChallenge.expiresAt}
          resendAvailableAt={emailChallenge.resendAvailableAt}
          resetKey={emailChallenge.challengeToken}
          onVerify={verifyEmail}
          onResend={resendEmailVerification}
        />
      ) : (
        <div className="security-action-row">
          <p>Verify ownership of your work email with a short-lived, one-time code.</p>
          <button
            className="button small"
            type="button"
            onClick={() => void requestEmailVerification()}
            disabled={otpStatus === 'SENDING'}
          >
            {otpStatus === 'SENDING' ? 'Sending code…' : 'Verify email'}
          </button>
        </div>
      )}
    </section>
  );
}
