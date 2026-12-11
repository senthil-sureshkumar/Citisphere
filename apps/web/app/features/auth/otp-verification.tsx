'use client';

import { ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';

export type OtpUiStatus =
  | 'IDLE'
  | 'SENDING'
  | 'CODE_SENT'
  | 'VERIFYING'
  | 'INVALID'
  | 'EXPIRED'
  | 'ATTEMPTS_EXHAUSTED'
  | 'COOLDOWN'
  | 'SUCCESS'
  | 'ERROR';

type OtpVerificationProps = {
  description: string;
  status: OtpUiStatus;
  message?: string;
  expiresAt?: string;
  resendAvailableAt?: string;
  resetKey?: string | number;
  verifyLabel?: string;
  onVerify: (code: string) => void | Promise<void>;
  onResend: () => void | Promise<void>;
};

const STATUS_COPY: Partial<Record<OtpUiStatus, string>> = {
  SENDING: 'Sending a new verification code…',
  CODE_SENT: 'A six-digit code is ready for verification.',
  VERIFYING: 'Verifying your code…',
  INVALID: 'That code is not valid. Check the email and try again.',
  EXPIRED: 'This code has expired. Request a new code to continue.',
  ATTEMPTS_EXHAUSTED: 'This code can no longer be used. Request a new code to continue.',
  COOLDOWN: 'Please wait before requesting another code.',
  SUCCESS: 'Identity verified successfully.',
  ERROR: 'The verification request could not be completed. Try again.',
};

function secondsUntil(value?: string) {
  if (!value) return 0;
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 1_000));
}

export function maskEmail(email: string) {
  const [local, domain] = email.trim().split('@');
  if (!local || !domain) return 'your work email';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(3, local.length - visible.length))}@${domain}`;
}

export function OtpVerification({
  description,
  status,
  message,
  expiresAt,
  resendAvailableAt,
  resetKey,
  verifyLabel = 'Verify code',
  onVerify,
  onResend,
}: OtpVerificationProps) {
  const [otp, setOtp] = useState('');
  const [clock, setClock] = useState(() => Date.now());
  const cells = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    setOtp('');
    cells.current[0]?.focus();
  }, [resetKey]);

  useEffect(() => {
    if (!expiresAt && !resendAvailableAt) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [expiresAt, resendAvailableAt]);

  const expired = useMemo(() => Boolean(expiresAt && new Date(expiresAt).getTime() <= clock), [clock, expiresAt]);
  const effectiveStatus = expired && !['SUCCESS', 'SENDING'].includes(status) ? 'EXPIRED' : status;
  const resendSeconds = secondsUntil(resendAvailableAt);
  const busy = effectiveStatus === 'VERIFYING' || effectiveStatus === 'SENDING';
  const locked = effectiveStatus === 'SUCCESS';

  function updateDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = otp.padEnd(6, ' ').split('');
    next[index] = digit || ' ';
    const normalized = next.join('').replace(/\s/g, '').slice(0, 6);
    setOtp(normalized);
    if (digit && index < 5) cells.current[index + 1]?.focus();
  }

  function handleKey(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      cells.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      cells.current[index + 1]?.focus();
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (otp[index]) {
        setOtp(`${otp.slice(0, index)}${otp.slice(index + 1)}`);
      } else if (index > 0) {
        setOtp(`${otp.slice(0, index - 1)}${otp.slice(index)}`);
        cells.current[index - 1]?.focus();
      }
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setOtp(pasted);
    cells.current[Math.min(pasted.length, 6) - 1]?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (otp.length === 6 && !busy && !locked && !expired) void onVerify(otp);
  }

  async function resend() {
    if (resendSeconds || busy || locked) return;
    setOtp('');
    await onResend();
    cells.current[0]?.focus();
  }

  const feedback = message || STATUS_COPY[effectiveStatus];
  return (
    <form className="otp-verification" onSubmit={submit} aria-busy={busy}>
      <div className="otp-heading">
        <span aria-hidden="true">
          <ShieldCheck size={20} />
        </span>
        <div>
          <h3>Verify your identity</h3>
          <p>{description}</p>
        </div>
      </div>
      <fieldset disabled={busy || locked}>
        <legend>Six-digit verification code</legend>
        <div className="otp-cells" role="group" aria-label="Six-digit verification code">
          {Array.from({ length: 6 }, (_, index) => (
            <input
              key={index}
              ref={(node) => {
                cells.current[index] = node;
              }}
              aria-label={`Verification code digit ${index + 1} of 6`}
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              pattern="[0-9]*"
              maxLength={1}
              value={otp[index] ?? ''}
              onChange={(event) => updateDigit(index, event.target.value)}
              onKeyDown={(event) => handleKey(index, event)}
              onPaste={handlePaste}
              autoFocus={index === 0}
            />
          ))}
        </div>
      </fieldset>
      {feedback && (
        <div
          className={`otp-feedback ${['INVALID', 'EXPIRED', 'ATTEMPTS_EXHAUSTED', 'ERROR'].includes(effectiveStatus) ? 'error' : ''}`}
          role={['INVALID', 'EXPIRED', 'ATTEMPTS_EXHAUSTED', 'ERROR'].includes(effectiveStatus) ? 'alert' : 'status'}
          aria-live="polite"
        >
          {effectiveStatus === 'SUCCESS' ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
          <span>{feedback}</span>
        </div>
      )}
      <div className="otp-actions">
        <button className="button" disabled={otp.length !== 6 || busy || locked || expired}>
          {effectiveStatus === 'VERIFYING' ? 'Verifying…' : verifyLabel}
        </button>
        <button
          className="otp-resend"
          type="button"
          onClick={() => void resend()}
          disabled={Boolean(resendSeconds) || busy || locked}
        >
          <RefreshCw size={15} />
          {effectiveStatus === 'SENDING'
            ? 'Sending…'
            : resendSeconds
              ? `Resend code in ${resendSeconds}s`
              : 'Resend code'}
        </button>
      </div>
    </form>
  );
}
