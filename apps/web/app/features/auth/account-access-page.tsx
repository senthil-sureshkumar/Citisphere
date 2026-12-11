'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import { apiActivate, apiInvitation, apiResetPassword } from '../../api';
import { tenantColor } from '../shared/brand-color';
import { Logo } from '../public/logo';

export function AccountAccessPage({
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
