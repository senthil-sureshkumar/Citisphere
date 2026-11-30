'use client';

import { formatDate } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Laptop, ShieldCheck, Smartphone } from 'lucide-react';
import {
  ApiRequestError,
  apiAccountSecurityStatus,
  apiGet,
  apiRequest,
  apiRequestEmailVerification,
  apiResendEmailVerification,
  apiVerifyEmail,
  type AccountSecurityStatus,
  type OtpChallengeResponse,
} from '../../api';
import { maskEmail, OtpVerification, type OtpUiStatus } from '../../otp-verification';
import { WorkflowHeading as Heading, WorkflowLoading as Loading } from '../../workflow-ui';

type AccountSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  current: boolean;
};
export function AccountSecurityPage() {
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [securityStatus, setSecurityStatus] = useState<AccountSecurityStatus>({
    mfaEnabled: false,
    emailVerifiedAt: null,
  });
  const [email, setEmail] = useState('');
  const [emailChallenge, setEmailChallenge] = useState<OtpChallengeResponse | null>(null);
  const [otpStatus, setOtpStatus] = useState<OtpUiStatus>('IDLE');
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [mfaSaving, setMfaSaving] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, m, profile] = await Promise.all([
        apiGet<AccountSession[]>('/auth/sessions'),
        apiAccountSecurityStatus(),
        apiGet<{ workEmail: string }>('/profile/me'),
      ]);
      setSessions(s);
      setSecurityStatus(m);
      setEmail(profile.workEmail);
      setFailed(false);
      setLoaded(true);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load account security');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (data.newPassword !== data.confirmPassword) {
      setFailed(true);
      setMessage('New passwords do not match.');
      return;
    }
    setPasswordSaving(true);
    try {
      setFailed(false);
      const result = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword }),
      });
      setMessage(result.message);
      form.reset();
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to change password');
    } finally {
      setPasswordSaving(false);
    }
  }
  async function revoke(id: string) {
    try {
      setFailed(false);
      await apiRequest(`/auth/sessions/${id}/revoke`, { method: 'POST', body: '{}' });
      setMessage('The selected device was signed out.');
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to revoke session');
    }
  }
  async function changeMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const currentPassword = String(new FormData(form).get('currentPassword') ?? '');
    setMfaSaving(true);
    try {
      setFailed(false);
      const result = await apiRequest<{ mfaEnabled: boolean }>('/auth/mfa', {
        method: 'POST',
        body: JSON.stringify({ enabled: !securityStatus.mfaEnabled, currentPassword }),
      });
      setSecurityStatus((current) => ({ ...current, mfaEnabled: result.mfaEnabled }));
      setMessage(`Two-step verification ${result.mfaEnabled ? 'enabled' : 'disabled'}.`);
      form.reset();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to update two-step verification');
    } finally {
      setMfaSaving(false);
    }
  }

  async function requestEmailVerification() {
    setOtpStatus('SENDING');
    setFailed(false);
    setMessage('');
    try {
      const result = await apiRequestEmailVerification();
      if (result.alreadyVerified) {
        setSecurityStatus((current) => ({ ...current, emailVerifiedAt: result.emailVerifiedAt }));
        setOtpStatus('SUCCESS');
        setMessage(result.message);
        return;
      }
      setEmailChallenge(result);
      setOtpAttempts(0);
      setOtpStatus('CODE_SENT');
      setMessage(result.message || 'A verification code has been queued for delivery.');
    } catch (error) {
      setFailed(true);
      setOtpStatus(error instanceof ApiRequestError && error.retryAfterSeconds ? 'COOLDOWN' : 'ERROR');
      setMessage(error instanceof Error ? error.message : 'Unable to request an email verification code.');
    }
  }

  async function verifyEmail(code: string) {
    if (!emailChallenge) return;
    setOtpStatus('VERIFYING');
    setFailed(false);
    setMessage('');
    try {
      const result = await apiVerifyEmail(emailChallenge.challengeToken, code);
      setSecurityStatus((current) => ({ ...current, emailVerifiedAt: result.emailVerifiedAt }));
      setEmailChallenge(null);
      setOtpAttempts(0);
      setOtpStatus('SUCCESS');
      setMessage(result.message);
    } catch (error) {
      const nextAttempts = otpAttempts + 1;
      setOtpAttempts(nextAttempts);
      setFailed(true);
      setOtpStatus(nextAttempts >= 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID');
      setMessage(
        nextAttempts >= 5
          ? 'This code can no longer be used. Request a new code to continue.'
          : error instanceof Error
            ? error.message
            : 'The verification code is invalid or expired.',
      );
    }
  }

  async function resendEmailVerification() {
    if (!emailChallenge) return;
    setOtpStatus('SENDING');
    setFailed(false);
    setMessage('');
    try {
      const result = await apiResendEmailVerification(emailChallenge.challengeToken);
      setEmailChallenge(result);
      setOtpAttempts(0);
      setOtpStatus('CODE_SENT');
      setMessage(result.message || 'A new email verification code has been queued.');
    } catch (error) {
      if (error instanceof ApiRequestError && error.retryAfterSeconds) {
        setEmailChallenge({
          ...emailChallenge,
          resendAvailableAt: new Date(Date.now() + error.retryAfterSeconds * 1_000).toISOString(),
        });
        setOtpStatus('COOLDOWN');
      } else setOtpStatus('ERROR');
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to resend the verification code.');
    }
  }
  function device(userAgent?: string | null) {
    const value = userAgent?.toLowerCase() ?? '';
    return value.includes('mobile')
      ? 'Mobile device'
      : value.includes('windows')
        ? 'Windows computer'
        : value.includes('mac')
          ? 'Mac computer'
          : 'Web browser';
  }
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
                Verified {new Date(securityStatus.emailVerifiedAt).toLocaleString()}. Verification codes are sent only
                for security-sensitive account flows.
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
          <form className="security-card mfa-card" onSubmit={changeMfa}>
            <header>
              <span>
                <ShieldCheck size={20} />
              </span>
              <div>
                <h3>Two-step verification</h3>
                <p>Require a six-digit code after the password.</p>
              </div>
              <strong className={securityStatus.mfaEnabled ? 'healthy' : ''}>
                {securityStatus.mfaEnabled ? 'ENABLED' : 'DISABLED'}
              </strong>
            </header>
            <p>Codes expire after ten minutes and are delivered through the company email service.</p>
            <label>
              Current password
              <input name="currentPassword" type="password" autoComplete="current-password" minLength={10} required />
            </label>
            <button className="button small" disabled={mfaSaving}>
              {mfaSaving
                ? 'Updating…'
                : securityStatus.mfaEnabled
                  ? 'Disable two-step verification'
                  : 'Enable two-step verification'}
            </button>
          </form>
          <form className="security-card" onSubmit={changePassword}>
            <header>
              <span>
                <KeyRound size={20} />
              </span>
              <div>
                <h3>Change password</h3>
                <p>Other devices are signed out automatically.</p>
              </div>
            </header>
            <label>
              Current password
              <input name="currentPassword" type="password" autoComplete="current-password" minLength={10} required />
            </label>
            <label>
              New password
              <input name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
            </label>
            <label>
              Confirm new password
              <input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required />
            </label>
            <small>Use at least 12 characters. Avoid names, company details and reused passwords.</small>
            <button className="button small" disabled={passwordSaving}>
              {passwordSaving ? 'Updating password…' : 'Update password securely'}
            </button>
          </form>
        </div>
        <section className="security-card session-card">
          <header>
            <span>
              <Laptop size={20} />
            </span>
            <div>
              <h3>Signed-in devices</h3>
              <p>
                {sessions.length} active {sessions.length === 1 ? 'session' : 'sessions'}
              </p>
            </div>
          </header>
          {loading ? (
            <Loading />
          ) : (
            <div className="session-list">
              {sessions.map((item) => (
                <article key={item.id}>
                  <span>
                    {device(item.userAgent) === 'Mobile device' ? <Smartphone size={18} /> : <Laptop size={18} />}
                  </span>
                  <div>
                    <b>
                      {device(item.userAgent)} {item.current && <em>THIS DEVICE</em>}
                    </b>
                    <small>Last active {new Date(item.lastSeenAt).toLocaleString()}</small>
                    <small>
                      {item.ipAddress || 'Network address unavailable'} · expires {formatDate(item.expiresAt)}
                    </small>
                  </div>
                  {!item.current && <button onClick={() => void revoke(item.id)}>Sign out</button>}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
