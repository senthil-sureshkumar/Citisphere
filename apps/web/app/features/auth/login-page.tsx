'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Building2, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import {
  ApiRequestError,
  ApiSession,
  MfaChallenge,
  apiLogin,
  apiResendLoginOtp,
  apiVerifyMfa,
  storeSession,
} from '../../api';
import { maskEmail, OtpVerification, type OtpUiStatus } from './otp-verification';
import { PasswordResetFlow } from './password-reset-flow';
import { Logo } from '../public/logo';

export function Login({
  onBack,
  onEnter,
  onPlatform,
}: {
  onBack: () => void;
  onEnter: (role: string, persona: string, session: ApiSession) => void;
  onPlatform: () => void;
}) {
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [otpStatus, setOtpStatus] = useState<OtpUiStatus>('IDLE');
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const saved = window.localStorage.getItem('citisphere-remembered-email');
    const savedOrganization = window.localStorage.getItem('citisphere-organization-slug');
    if (saved || savedOrganization) {
      const timer = window.setTimeout(() => {
        if (saved) setEmail(saved);
        if (savedOrganization) setOrganizationSlug(savedOrganization);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);
  function enterSession(session: ApiSession, normalized: string) {
    const assignment =
      session.user.assignments.find((item) => item.role === 'HR') ??
      session.user.assignments.find((item) => item.role === 'EXECUTIVE') ??
      session.user.assignments[0];
    const nextRole = assignment?.role === 'HR' ? 'HR' : assignment?.role === 'EXECUTIVE' ? 'Executive' : 'Employee';
    const nextPersona =
      assignment?.executivePosition === 'DEPARTMENT_HEAD'
        ? 'Department Head'
        : (assignment?.executivePosition ?? 'CEO');
    if (remember) window.localStorage.setItem('citisphere-remembered-email', normalized);
    else window.localStorage.removeItem('citisphere-remembered-email');
    window.localStorage.setItem('citisphere-organization-slug', organizationSlug.trim().toLowerCase());
    storeSession(session, remember);
    onEnter(nextRole, nextPersona, session);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    setLoading(true);
    setMessage('');
    try {
      const result = await apiLogin(normalized, password, organizationSlug.trim().toLowerCase());
      if ('mfaRequired' in result) {
        setChallenge(result);
        setOtpStatus('CODE_SENT');
        setOtpAttempts(0);
        setMessage('A six-digit verification code was sent to your work email.');
        setLoading(false);
        return;
      }
      enterSession(result, normalized);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to connect to CitiSphere.');
      setLoading(false);
    }
  }

  async function verifyLoginOtp(code: string) {
    if (!challenge) return;
    setLoading(true);
    setOtpStatus('VERIFYING');
    setMessage('');
    try {
      enterSession(await apiVerifyMfa(challenge.challengeToken, code), email.trim().toLowerCase());
    } catch (error) {
      const nextAttempts = otpAttempts + 1;
      setOtpAttempts(nextAttempts);
      setOtpStatus(nextAttempts >= 5 ? 'ATTEMPTS_EXHAUSTED' : 'INVALID');
      setMessage(
        nextAttempts >= 5
          ? 'This code can no longer be used. Request a new code to continue.'
          : error instanceof Error
            ? error.message
            : 'The verification code is invalid or expired.',
      );
      setLoading(false);
    }
  }

  async function resendLoginOtp() {
    if (!challenge) return;
    setOtpStatus('SENDING');
    setMessage('');
    try {
      const result = await apiResendLoginOtp(challenge.challengeToken);
      setChallenge(result);
      setOtpAttempts(0);
      setOtpStatus('CODE_SENT');
      setMessage('A new verification code was sent. The previous code is no longer valid.');
    } catch (error) {
      if (error instanceof ApiRequestError && error.retryAfterSeconds) {
        setChallenge({
          ...challenge,
          resendAvailableAt: new Date(Date.now() + error.retryAfterSeconds * 1_000).toISOString(),
        });
        setOtpStatus('COOLDOWN');
      } else setOtpStatus('ERROR');
      setMessage(error instanceof Error ? error.message : 'Unable to resend the verification code.');
    }
  }

  if (recovering)
    return (
      <main className="login-view signin-view">
        <section className="login-story signin-story">
          <Logo />
          <div>
            <p className="eyebrow">Secure recovery</p>
            <h1>
              Recover access.
              <br />
              Keep your account protected.
            </h1>
            <p>A purpose-bound verification code confirms identity before a password can be changed.</p>
          </div>
        </section>
        <section className="login-panel auth-login">
          <PasswordResetFlow
            initialOrganizationSlug={organizationSlug}
            initialEmail={email}
            onBack={() => {
              setRecovering(false);
              setMessage('');
            }}
          />
        </section>
      </main>
    );

  if (challenge)
    return (
      <main className="login-view signin-view">
        <button
          className="back-home"
          onClick={() => {
            setChallenge(null);
            setOtpStatus('IDLE');
            setOtpAttempts(0);
            setMessage('');
          }}
        >
          ← Back to login
        </button>
        <section className="login-story signin-story">
          <Logo />
          <div>
            <p className="eyebrow">Two-step verification</p>
            <h1>
              One more step.
              <br />
              Confirm it’s you.
            </h1>
            <p>A short-lived code protects your workspace even when a password is exposed.</p>
          </div>
        </section>
        <section className="login-panel auth-login">
          <div>
            <div className="login-panel-mark">
              <span>
                <ShieldCheck size={20} />
              </span>
              <div>
                <b>Two-step verification</b>
                <small>{maskEmail(email)}</small>
              </div>
            </div>
            <OtpVerification
              description={`We sent a six-digit code to ${maskEmail(email)}. It expires after ten minutes.`}
              status={otpStatus}
              message={message}
              expiresAt={challenge.expiresAt}
              resendAvailableAt={challenge.resendAvailableAt}
              resetKey={challenge.challengeToken}
              verifyLabel="Verify and enter workspace"
              onVerify={verifyLoginOtp}
              onResend={resendLoginOtp}
            />
          </div>
        </section>
      </main>
    );
  return (
    <main className="login-view signin-view">
      <button className="back-home" onClick={onBack}>
        ← Back to homepage
      </button>
      <section className="login-story signin-story">
        <Logo />
        <div>
          <p className="eyebrow">One secure people platform</p>
          <h1>
            Welcome back.
            <br />
            Your workspace is ready.
          </h1>
          <p>Continue to the exact employee, HR or leadership scope assigned to your account.</p>
        </div>
        <div className="login-value-card">
          <span>
            <ShieldCheck size={22} />
          </span>
          <div>
            <b>Protected by role and scope</b>
            <p>Personal records stay private. Organization data follows your assigned permissions.</p>
          </div>
          {[
            ['Workforce signals', 'Live'],
            ['Audit trail', 'Enabled'],
            ['Data scope', 'Verified'],
          ].map(([label, value]) => (
            <article key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
      </section>
      <section className="login-panel auth-login standard-login-panel">
        <div>
          <div className="login-panel-mark">
            <span>
              <LockKeyhole size={20} />
            </span>
            <div>
              <b>Secure access</b>
              <small>Invite-only company workspace</small>
            </div>
          </div>
          <p className="eyebrow">Welcome back</p>
          <h2>Log in to CitiSphere</h2>
          <p className="login-help">Enter the company code included in your invitation and your work account.</p>
          <form onSubmit={submit}>
            <label htmlFor="company-code">Company code</label>
            <div className="form-field">
              <Building2 size={18} />
              <input
                id="company-code"
                value={organizationSlug}
                onChange={(event) => setOrganizationSlug(event.target.value)}
                placeholder="company-name"
                required
              />
            </div>
            <label htmlFor="work-email">Work email</label>
            <div className="form-field">
              <Mail size={18} />
              <input
                id="work-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                required
              />
            </div>
            <div className="password-label">
              <label htmlFor="work-password">Password</label>
              <button type="button" onClick={() => setRecovering(true)}>
                Forgot password?
              </button>
            </div>
            <div className="form-field">
              <LockKeyhole size={18} />
              <input
                id="work-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <label className="remember-row">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />{' '}
              Remember my work email on this device
            </label>
            {message && (
              <div className="auth-message" role="status" aria-live="polite">
                {message}
              </div>
            )}
            <button className="button sign-in" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in →'}
            </button>
          </form>
          <button className="platform-admin-entry" onClick={onPlatform}>
            CitiSphere platform administration
          </button>
        </div>
      </section>
    </main>
  );
}
