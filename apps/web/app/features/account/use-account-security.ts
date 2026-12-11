import { useCallback, useEffect, useState } from 'react';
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
import { type OtpUiStatus } from '../auth/otp-verification';

export type AccountSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  current: boolean;
};

export function useAccountSecurity() {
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
  return {
    sessions,
    setSessions,
    securityStatus,
    setSecurityStatus,
    email,
    setEmail,
    emailChallenge,
    setEmailChallenge,
    otpStatus,
    setOtpStatus,
    otpAttempts,
    setOtpAttempts,
    message,
    setMessage,
    failed,
    setFailed,
    loading,
    setLoading,
    loaded,
    setLoaded,
    passwordSaving,
    setPasswordSaving,
    mfaSaving,
    setMfaSaving,
    load,
    changePassword,
    revoke,
    changeMfa,
    requestEmailVerification,
    verifyEmail,
    resendEmailVerification,
    device,
  };
}

export type AccountSecurityState = ReturnType<typeof useAccountSecurity>;
