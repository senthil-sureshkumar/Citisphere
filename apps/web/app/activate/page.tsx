'use client';

import { Brand, Button } from '@citisphere/ui';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import './activation.css';

export default function ActivatePage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') ?? '');
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    if (password !== confirm) {
      setMessage('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const result = await api<{ message: string }>('/auth/activate', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage(result.message);
      setComplete(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to activate account');
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="activation-page">
      <section className="activation-card">
        <Brand />
        <span className="activation-icon">{complete ? <CheckCircle2 size={25} /> : <KeyRound size={25} />}</span>
        <p className="eyebrow">SECURE ACCOUNT ACTIVATION</p>
        <h1>{complete ? 'Your account is ready.' : 'Create your password.'}</h1>
        <p>
          {complete
            ? 'Your invitation has been accepted and your CitiSphere access is active.'
            : 'Choose a strong password to activate your company workspace. This link can only be used once.'}
        </p>
        {complete ? (
          <Link className="cs-button" href="/">
            Continue to login
          </Link>
        ) : (
          <form onSubmit={submit}>
            <label>
              Activation token
              <input value={token} onChange={(event) => setToken(event.target.value)} required />
            </label>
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
            {message && <div className="error-message">{message}</div>}
            <Button disabled={loading}>{loading ? 'Activating securely…' : 'Activate my account'}</Button>
          </form>
        )}
        <footer>
          <ShieldCheck size={15} /> Single-use activation · Passwords are never emailed
        </footer>
      </section>
    </main>
  );
}
