'use client';

import { plural } from '../shared/format';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '../../api';
import { AccessRequestsPanel } from '../platform/access-requests-panel';
import { Logo } from '../public/logo';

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
export function PlatformAdminPage({ onBack }: { onBack: () => void }) {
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
            setMessage('');
            setCreatedLink('');
            setOrganizations(null);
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
