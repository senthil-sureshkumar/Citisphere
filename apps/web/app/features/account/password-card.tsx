'use client';

import { KeyRound } from 'lucide-react';
import type { AccountSecurityState } from './use-account-security';

export function PasswordCard({ g }: { g: AccountSecurityState }) {
  const { passwordSaving, changePassword } = g;
  return (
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
  );
}
