'use client';

import { useId, useState } from 'react';
import { Check, Eye, EyeOff, Minus } from 'lucide-react';

type PasswordFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  autoComplete?: string;
  minLength?: number;
};

/** Password input with a show/hide toggle. Keeps the label, autocomplete and required behaviour of a plain input. */
export function PasswordField({
  label,
  value,
  onChange,
  id,
  autoComplete = 'new-password',
  minLength = 12,
}: PasswordFieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const [shown, setShown] = useState(false);
  return (
    <div className="password-field">
      <label htmlFor={inputId}>{label}</label>
      <div className="password-field-control">
        <input
          id={inputId}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={minLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required
        />
        <button
          type="button"
          className="password-field-toggle"
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={() => setShown((current) => !current)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

/** Live checklist that explains what a good new password looks like. Guidance only; the server enforces the rules. */
export function PasswordChecklist({ password, confirm }: { password: string; confirm: string }) {
  const rules = [
    { ok: password.length >= 12, text: 'At least 12 characters' },
    { ok: /[a-z]/.test(password) && /[A-Z]/.test(password), text: 'Upper and lower case letters' },
    { ok: /\d/.test(password), text: 'A number' },
    { ok: /[^A-Za-z0-9]/.test(password), text: 'A symbol' },
    { ok: password.length > 0 && password === confirm, text: 'Both entries match' },
  ];
  const met = rules.filter((rule) => rule.ok).length;
  return (
    <div className="password-checklist" aria-live="polite">
      <div className="password-meter" aria-hidden="true">
        {rules.map((rule, index) => (
          <i key={rule.text} data-on={index < met ? 'true' : undefined} />
        ))}
      </div>
      <ul>
        {rules.map((rule) => (
          <li key={rule.text} data-ok={rule.ok ? 'true' : 'false'}>
            {rule.ok ? <Check size={14} aria-hidden="true" /> : <Minus size={14} aria-hidden="true" />}
            <span>{rule.text}</span>
            <span className="sr-only">{rule.ok ? ' met' : ' not met yet'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
