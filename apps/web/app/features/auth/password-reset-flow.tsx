'use client';

import { FormEvent, useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import {
  ApiRequestError,
  apiCompletePasswordReset,
  apiRequestPasswordResetOtp,
  apiResendPasswordResetOtp,
  apiVerifyPasswordResetOtp,
  type OtpChallengeResponse,
} from '../../api';
import { maskEmail, OtpVerification, type OtpUiStatus } from './otp-verification';

type ResetStep = 'REQUEST' | 'VERIFY' | 'PASSWORD' | 'SUCCESS';

function retryTime(error: unknown) {
  return error instanceof ApiRequestError && error.retryAfterSeconds
    ? new Date(Date.now() + error.retryAfterSeconds * 1_000).toISOString()
    : undefined;
}

export function PasswordResetFlow({
  initialOrganizationSlug,
  initialEmail,
  onBack,
}: {
  initialOrganizationSlug: string;
  initialEmail: string;
  onBack: () => void;
}) {
  const [step, setStep] = useState<ResetStep>('REQUEST');
  const [organizationSlug, setOrganizationSlug] = useState(initialOrganizationSlug);
  const [email, setEmail] = useState(initialEmail);
  const [challenge, setChallenge] = useState<OtpChallengeResponse | null>(null);
  const [resetAuthorization, setResetAuthorization] = useState('');
  const [status, setStatus] = useState<OtpUiStatus>('IDLE');
  const [message, setMessage] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setStatus('SENDING');
    setMessage('');
    try {
      const result = await apiRequestPasswordResetOtp(
        organizationSlug.trim().toLowerCase(),
        email.trim().toLowerCase(),
      );
      setChallenge(result);
      setStatus('CODE_SENT');
      setMessage(result.message || 'If that account exists, a password reset code has been queued.');
      setStep('VERIFY');
    } catch (error) {
      setStatus('ERROR');
      setMessage(error instanceof Error ? error.message : 'Unable to start password recovery.');
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(code: string) {
    if (!challenge) return;
    setStatus('VERIFYING');
    setMessage('');
    try {
      const result = await apiVerifyPasswordResetOtp(challenge.challengeToken, code);
      setResetAuthorization(result.resetToken);
      setChallenge(null);
      setAttempts(0);
      setStatus('SUCCESS');
      setStep('PASSWORD');
    } catch (error) {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setStatus(nextAttempts >= 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID');
      setMessage(
        nextAttempts >= 5
          ? 'This code can no longer be used. Request a new code to continue.'
          : error instanceof Error
            ? error.message
            : 'The verification code is invalid or expired.',
      );
    }
  }

  async function resendCode() {
    if (!challenge) return;
    setStatus('SENDING');
    setMessage('');
    try {
      const result = await apiResendPasswordResetOtp(challenge.challengeToken);
      setChallenge(result);
      setAttempts(0);
      setStatus('CODE_SENT');
      setMessage(result.message || 'A new password reset code has been queued.');
    } catch (error) {
      const resendAvailableAt = retryTime(error);
      if (resendAvailableAt) setChallenge({ ...challenge, resendAvailableAt });
      setStatus(resendAvailableAt ? 'COOLDOWN' : 'ERROR');
      setMessage(error instanceof Error ? error.message : 'Unable to resend the code.');
    }
  }

  async function completeReset(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }
    if (!resetAuthorization) {
      setMessage('Your reset authorization is no longer available. Request a new code.');
      setStep('REQUEST');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const result = await apiCompletePasswordReset(resetAuthorization, password);
      setResetAuthorization('');
      setPassword('');
      setConfirmPassword('');
      setMessage(result.message);
      setStep('SUCCESS');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update the password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="password-reset-flow">
      <button className="auth-back-button" type="button" onClick={onBack}>
        <ArrowLeft size={16} /> Back to sign in
      </button>
      {step === 'REQUEST' && (
        <>
          <div className="login-panel-mark">
            <span>
              <Mail size={20} />
            </span>
            <div>
              <b>Secure account recovery</b>
              <small>Verification code and password reset</small>
            </div>
          </div>
          <p className="eyebrow">Forgot password</p>
          <h2>Recover your account</h2>
          <p className="login-help">
            Enter your company code and work email. For privacy, the response is the same for every request.
          </p>
          <form onSubmit={requestCode}>
            <label htmlFor="reset-company-code">Company code</label>
            <input
              id="reset-company-code"
              value={organizationSlug}
              onChange={(event) => setOrganizationSlug(event.target.value)}
              autoComplete="organization"
              required
            />
            <label htmlFor="reset-email">Work email</label>
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
            {message && (
              <div className="auth-message" role="alert" aria-live="polite">
                {message}
              </div>
            )}
            <button className="button sign-in" disabled={loading}>
              {loading ? 'Requesting…' : 'Send verification code'}
            </button>
          </form>
        </>
      )}
      {step === 'VERIFY' && challenge && (
        <OtpVerification
          description={`Enter the code sent to ${maskEmail(email)}. The response remains private even if the account is unavailable.`}
          status={status}
          message={message}
          expiresAt={challenge.expiresAt}
          resendAvailableAt={challenge.resendAvailableAt}
          resetKey={challenge.challengeToken}
          verifyLabel="Continue securely"
          onVerify={verifyCode}
          onResend={resendCode}
        />
      )}
      {step === 'PASSWORD' && (
        <form className="reset-password-form" onSubmit={completeReset}>
          <div className="login-panel-mark">
            <span>
              <KeyRound size={20} />
            </span>
            <div>
              <b>Code accepted</b>
              <small>Create a new password</small>
            </div>
          </div>
          <h2>Set a new password</h2>
          <p className="login-help">Your short-lived reset authorization stays only in this page and is used once.</p>
          <label htmlFor="new-reset-password">New password</label>
          <input
            id="new-reset-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <label htmlFor="confirm-reset-password">Confirm password</label>
          <input
            id="confirm-reset-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
          <small>Use at least 12 characters with a mix of words, numbers and symbols.</small>
          {message && (
            <div className="auth-message" role="alert" aria-live="polite">
              {message}
            </div>
          )}
          <button className="button sign-in" disabled={loading}>
            {loading ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      )}
      {step === 'SUCCESS' && (
        <div className="reset-success" role="status" aria-live="polite">
          <span>
            <CheckCircle2 size={24} />
          </span>
          <p className="eyebrow">Password updated</p>
          <h2>Your account is secure.</h2>
          <p>{message || 'Sign in with your new password. Other sessions have been disconnected.'}</p>
          <button className="button sign-in" type="button" onClick={onBack}>
            Return to sign in
          </button>
        </div>
      )}
    </div>
  );
}
