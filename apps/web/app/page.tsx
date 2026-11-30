'use client';
import { plural } from './features/shared/format';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Building2, CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import {
  ApiRequestError,
  ApiSession,
  MfaChallenge,
  apiActivate,
  apiInvitation,
  apiLogin,
  apiRequest,
  apiResendLoginOtp,
  apiResetPassword,
  apiVerifyMfa,
  restoreSession,
  storeSession,
} from './api';
import { AccessRequestsPanel } from './features/platform/access-requests-panel';
import { maskEmail, OtpVerification, type OtpUiStatus } from './otp-verification';
import { PasswordResetFlow } from './password-reset-flow';
import { tenantColor } from './brand-color';
import { LandingPage } from './features/public/landing-page';
import { Logo } from './features/public/logo';

const AccessibleWorkspace = dynamic(() => import('./workspace'), {
  loading: () => (
    <main className="workspace-loading">
      <span>Loading your workspace…</span>
    </main>
  ),
});
function Login({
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
function AccountAccessPage({
  mode,
  token,
  onLogin,
}: {
  mode: 'activate' | 'reset';
  token: string;
  onLogin: () => void;
}) {
  const [info, setInfo] = useState<{
    email: string;
    firstName: string;
    organization: { name: string; primaryColor: string };
  } | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (mode === 'activate')
        apiInvitation(token)
          .then((data) => setInfo(data))
          .catch((error) => setMessage(error instanceof Error ? error.message : 'Invitation is unavailable'))
          .finally(() => setLoading(false));
      else setLoading(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, token]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setMessage('Passwords do not match.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      if (mode === 'activate') await apiActivate(token, password);
      else await apiResetPassword(token, password);
      setDone(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update the account.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="account-access-page">
      <button className="back-home" onClick={onLogin}>
        ← Back to login
      </button>
      <section className="account-access-card">
        <Logo />
        <span className="access-icon">
          <ShieldCheck size={25} />
        </span>
        {done ? (
          <>
            <p className="eyebrow">Account secured</p>
            <h1>{mode === 'activate' ? 'Welcome to CitiSphere.' : 'Password updated.'}</h1>
            <p>Your account is ready. Continue with your company code and work email.</p>
            <button className="button" onClick={onLogin}>
              Continue to login →
            </button>
          </>
        ) : (
          <>
            <p className="eyebrow">{mode === 'activate' ? 'Secure account activation' : 'Account recovery'}</p>
            <h1>
              {loading
                ? 'Checking your link…'
                : mode === 'activate'
                  ? `Welcome${info?.firstName ? `, ${info.firstName}` : ''}.`
                  : 'Create a new password.'}
            </h1>
            {info && (
              <div
                className="activation-tenant"
                style={{ '--tenant-color': tenantColor(info.organization.primaryColor) } as React.CSSProperties}
              >
                <Building2 size={19} />
                <div>
                  <b>{info.organization.name}</b>
                  <small>{info.email}</small>
                </div>
              </div>
            )}
            <p>
              {mode === 'activate'
                ? 'Create your own password. This one-time invitation will become invalid immediately after activation.'
                : 'The reset link expires after 30 minutes and signs out your other sessions.'}
            </p>
            {!loading && !message && (
              <form onSubmit={submit}>
                <label>
                  New password
                  <input
                    type="password"
                    minLength={12}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    type="password"
                    minLength={12}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    required
                  />
                </label>
                <small>Use at least 12 characters with a mix of words, numbers and symbols.</small>
                <button className="button" disabled={loading}>
                  {loading ? 'Saving securely…' : mode === 'activate' ? 'Activate account →' : 'Reset password →'}
                </button>
              </form>
            )}
            {message && (
              <div className="auth-message" role="status">
                {message}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

type PlatformOrganization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  subscriptions: Array<{ plan: string; status: string; employeeLimit: number | null }>;
  _count: { employees: number; users: number; invitations: number };
};
function toCompanyCode(value: string, trim = true) {
  const code = value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return trim ? code.replace(/^-|-$/g, '') : code.replace(/^-/, '');
}
function PlatformAdminPage({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState(() =>
    typeof window === 'undefined' ? '' : window.sessionStorage.getItem('citisphere-platform-token') || '',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizations, setOrganizations] = useState<PlatformOrganization[] | null>(null);
  const [message, setMessage] = useState('');
  const [createdLink, setCreatedLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    plan: 'PROFESSIONAL',
    adminEmail: '',
    adminFirstName: '',
    adminLastName: '',
    adminJobTitle: '',
  });
  const load = useCallback(
    async (accessToken = token) => {
      if (!accessToken) return;
      try {
        setOrganizations(await apiRequest<PlatformOrganization[]>('/platform/organizations', {}, accessToken));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to load organizations');
      }
    },
    [token],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (token) void load(token);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [token, load]);
  async function login(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const result = await apiRequest<{ accessToken: string }>('/platform/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      window.sessionStorage.setItem('citisphere-platform-token', result.accessToken);
      setToken(result.accessToken);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Administrator login failed');
    } finally {
      setLoading(false);
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setCreatedLink('');
    try {
      const result = await apiRequest<{ invitation: { activationUrl: string } }>(
        '/platform/organizations',
        { method: 'POST', body: JSON.stringify(form) },
        token,
      );
      setCreatedLink(result.invitation.activationUrl);
      setForm({ ...form, name: '', slug: '', adminEmail: '', adminFirstName: '', adminLastName: '' });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Company creation failed');
    } finally {
      setLoading(false);
    }
  }
  async function toggle(org: PlatformOrganization) {
    setMessage('');
    try {
      await apiRequest(
        `/platform/organizations/${org.id}`,
        { method: 'PATCH', body: JSON.stringify({ status: org.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }) },
        token,
      );
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update company');
    }
  }
  async function remove(org: PlatformOrganization) {
    const confirmation = window.prompt(
      `Schedule ${org.name} for deletion after a 30-day recovery period. Type the company code “${org.slug}” to continue.`,
    );
    if (confirmation === null) return;
    const reason = window.prompt(
      'Enter the customer request, ticket number, or another deletion reason (minimum 10 characters).',
    );
    if (reason === null) return;
    setMessage('');
    try {
      await apiRequest(
        `/platform/organizations/${org.id}`,
        {
          method: 'DELETE',
          body: JSON.stringify({ confirmation: confirmation.trim().toLowerCase(), reason: reason.trim() }),
        },
        token,
      );
      setMessage(`${org.name} was suspended and scheduled for deletion after the recovery period.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to schedule company deletion');
    }
  }
  if (!token)
    return (
      <main className="platform-admin-page">
        <button className="back-home" onClick={onBack}>
          ← Back to login
        </button>
        <form className="platform-login" onSubmit={login}>
          <div className="platform-login-head">
            <Logo />
            <span>
              <ShieldCheck size={22} />
            </span>
          </div>
          <p className="eyebrow">Private control plane</p>
          <h1>Platform administration</h1>
          <p>Only CitiSphere operators can provision or suspend company workspaces.</p>
          <label htmlFor="administrator-email">
            Administrator email
            <input
              id="administrator-email"
              autoComplete="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label htmlFor="administrator-password">
            Password
            <input
              id="administrator-password"
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {message && (
            <div className="auth-message" role="status" aria-live="polite">
              {message}
            </div>
          )}
          <button className="button" disabled={loading}>
            Sign in securely →
          </button>
        </form>
      </main>
    );
  return (
    <main className="platform-admin-page platform-console">
      <header>
        <div className="platform-console-heading">
          <Logo />
          <div className="platform-console-title">
            <small>PRIVATE CONTROL PLANE</small>
            <h1>Company provisioning</h1>
            <p>Provision, monitor and manage every CitiSphere workspace.</p>
          </div>
        </div>
        <button
          onClick={() => {
            window.sessionStorage.removeItem('citisphere-platform-token');
            setToken('');
          }}
        >
          Sign out
        </button>
      </header>
      <section className="platform-console-grid">
        <form className="company-create-card" onSubmit={create}>
          <div className="admin-card-kicker">
            <span>
              <Building2 size={16} />
            </span>
            <p className="eyebrow">New customer workspace</p>
          </div>
          <h2>Create a workspace</h2>
          <p className="admin-card-copy">
            Set up the company and nominate its first workspace owner. No password is emailed.
          </p>
          <div className="provision-step">
            <span>1</span>
            <div>
              <b>Company setup</b>
              <small>Workspace identity and subscription</small>
            </div>
          </div>
          <div className="field-pair">
            <label>
              Company name
              <input
                placeholder="Acme Corporation"
                value={form.name}
                onChange={(event) =>
                  setForm({
                    ...form,
                    name: event.target.value,
                    slug: toCompanyCode(event.target.value),
                  })
                }
                required
              />
            </label>
            <label>
              Company code
              <input
                placeholder="acme-corporation"
                value={form.slug}
                onChange={(event) => setForm({ ...form, slug: toCompanyCode(event.target.value, false) })}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                title="Use lowercase letters, numbers and single hyphens, for example acme-corporation"
                required
              />
            </label>
          </div>
          <label>
            Subscription plan
            <select value={form.plan} onChange={(event) => setForm({ ...form, plan: event.target.value })}>
              <option>TEAM</option>
              <option>STARTER</option>
              <option>PROFESSIONAL</option>
              <option>ENTERPRISE</option>
            </select>
          </label>
          <div className="provision-step">
            <span>2</span>
            <div>
              <b>First workspace owner</b>
              <small>The person responsible for initial company setup</small>
            </div>
          </div>
          <div className="field-pair">
            <label>
              First name
              <input
                placeholder="Maya"
                value={form.adminFirstName}
                onChange={(event) => setForm({ ...form, adminFirstName: event.target.value })}
                required
              />
            </label>
            <label>
              Last name
              <input
                placeholder="Bennett"
                value={form.adminLastName}
                onChange={(event) => setForm({ ...form, adminLastName: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Owner work email
            <input
              type="email"
              placeholder="owner@company.com"
              value={form.adminEmail}
              onChange={(event) => setForm({ ...form, adminEmail: event.target.value })}
              required
            />
            <small className="field-help">This verified work email becomes the owner’s CitiSphere sign-in ID.</small>
          </label>
          <label>
            Job title
            <input
              placeholder="e.g. Chief People Officer or Founder"
              value={form.adminJobTitle}
              onChange={(event) => setForm({ ...form, adminJobTitle: event.target.value })}
              required
            />
          </label>
          <div className="activation-delivery-note">
            <Mail size={18} />
            <div>
              <b>Secure activation</b>
              <small>CitiSphere sends a one-time activation link. The owner creates their own password.</small>
            </div>
          </div>
          {message && <div className="auth-message">{message}</div>}
          <button className="button" disabled={loading}>
            {loading ? 'Creating workspace…' : 'Create workspace & send activation →'}
          </button>
          {createdLink && (
            <div className="activation-link-result">
              <CheckCircle2 size={18} />
              <div>
                <b>Workspace created and activation queued</b>
                <a href={createdLink}>Open local activation link</a>
              </div>
            </div>
          )}
        </form>
        <AccessRequestsPanel token={token} />
        <section className="company-list-card">
          <div className="directory-heading">
            <div>
              <p className="eyebrow">Tenant directory</p>
              <h2>
                {organizations === null
                  ? 'Loading companies…'
                  : `${organizations.length} ${organizations.length === 1 ? 'company' : 'companies'}`}
              </h2>
            </div>
            <span className="directory-status">
              <span />
              All systems operational
            </span>
          </div>
          <div className="company-list">
            {(organizations ?? []).map((org) => (
              <article key={org.id}>
                <div className="company-identity">
                  <span>
                    <Building2 size={19} />
                  </span>
                  <div>
                    <b>{org.name}</b>
                    <small>
                      {org.slug} · {org.subscriptions[0]?.plan ?? 'No plan'}
                    </small>
                    <em>
                      {plural(org._count.employees, 'employee')} · {plural(org._count.invitations, 'pending invite')}
                    </em>
                  </div>
                </div>
                <strong className={org.status.toLowerCase()}>{org.status}</strong>
                <div className="company-actions">
                  <button onClick={() => toggle(org)}>{org.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button>
                  <button className="danger" aria-label={`Delete ${org.name}`} onClick={() => remove(org)}>
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}

export default function Home() {
  const [view, setView] = useState<'home' | 'login' | 'workspace' | 'platform' | 'activate' | 'reset'>('home');
  const [role, setRole] = useState('HR');
  const [persona, setPersona] = useState('CEO');
  const [session, setSession] = useState<ApiSession | null>(() =>
    typeof window === 'undefined' ? null : restoreSession(),
  );
  useEffect(() => {
    if (view !== 'workspace') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);
  const [accessToken, setAccessToken] = useState('');
  useEffect(() => {
    function restore() {
      const parts = window.location.hash.split('/');
      if (parts[0] === '#pricing') {
        setView('home');
        window.setTimeout(() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }), 0);
        return;
      }
      if (parts[0] === '#platform-operations') {
        setView('platform');
        return;
      }
      if (parts[0] === '#activate' && parts[1]) {
        setAccessToken(parts[1]);
        setView('activate');
        return;
      }
      if (parts[0] === '#reset-password' && parts[1]) {
        setAccessToken(parts[1]);
        setView('reset');
        return;
      }
      if (parts[0] === '#workspace' && ['employee', 'hr', 'executive'].includes(parts[1])) {
        const restoredRole = parts[1][0].toUpperCase() + parts[1].slice(1);
        setRole(restoredRole);
        setPersona(restoredRole === 'Executive' && parts[2] ? decodeURIComponent(parts[2]) : 'CEO');
        setView('workspace');
      } else if (!window.location.hash) setView('home');
    }
    const initial = window.setTimeout(restore, 0);
    window.addEventListener('popstate', restore);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', restore);
    };
  }, []);
  function enterWorkspace(nextRole: string, nextPersona: string, nextSession: ApiSession) {
    const defaultView = nextRole === 'Employee' ? 'Home' : nextRole === 'HR' ? 'HR Overview' : 'Executive Overview';
    const personaPath = nextRole === 'Executive' ? `/${encodeURIComponent(nextPersona)}` : '';
    window.history.pushState(
      { view: defaultView },
      '',
      `#workspace/${nextRole.toLowerCase()}${personaPath}/${encodeURIComponent(defaultView)}`,
    );
    window.scrollTo({ top: 0, behavior: 'instant' });
    setRole(nextRole);
    setPersona(nextPersona);
    setSession(nextSession);
    setView('workspace');
  }
  function returnHome() {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    setView('home');
  }
  if (view === 'login')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'workspace' && session)
    return (
      <AccessibleWorkspace
        key={`${role}-${persona}`}
        initialRole={role}
        initialPersona={persona}
        apiSession={session}
        onHome={returnHome}
      />
    );
  if (view === 'workspace')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'platform')
    return (
      <PlatformAdminPage
        onBack={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  if (view === 'activate' || view === 'reset')
    return (
      <AccountAccessPage
        mode={view}
        token={accessToken}
        onLogin={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  return <LandingPage onLogin={() => setView('login')} />;
}
