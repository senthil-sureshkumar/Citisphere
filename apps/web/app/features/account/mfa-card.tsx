'use client';

import { ShieldCheck } from 'lucide-react';
import type { AccountSecurityState } from './use-account-security';

export function MfaCard({ g }: { g: AccountSecurityState }) {
  const { securityStatus, mfaSaving, changeMfa } = g;
  return (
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
  );
}
