import type { DashboardSummary, SessionUser } from '@citisphere/contracts';

export type ApiAssignment = {
  role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
  scope: 'SELF' | 'DEPARTMENT' | 'ORGANIZATION';
  departmentId: string | null;
  executivePosition: 'CEO' | 'CFO' | 'CTO' | 'DEPARTMENT_HEAD' | 'OTHER' | null;
};

export type ApiSession = {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    userId: string;
    employeeId: string | null;
    email: string;
    organizationSlug: string;
    mustChangePassword?: boolean;
    assignments: ApiAssignment[];
  };
};

export type OtpChallengeResponse = {
  challengeToken: string;
  expiresAt: string;
  resendAvailableAt: string;
  message?: string;
};

export type MfaChallenge = OtpChallengeResponse & { mfaRequired: true };

export type AccountSecurityStatus = {
  mfaEnabled: boolean;
  emailVerifiedAt: string | null;
};

export type ApiDashboard = {
  workspace: 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
  metrics?: Record<string, number | string | null>;
  actions?: string[];
  employee?: { firstName: string; lastName: string; jobTitle: string };
  unreadNotifications?: number;
  leave?: Array<{ entitled: string; used: string; pending: string; leaveType: { name: string } }>;
  personal?: DashboardSummary['personal'];
  responsibility?: DashboardSummary['responsibility'];
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === 'production' ? '/api/citisphere' : 'http://localhost:4000/api/v1');
type ErrorPayload = { message?: string | string[]; retryAfterSeconds?: number };

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

const SESSION_KEY = 'citisphere-api-session';

/** A signed-in workspace whose session has ended must return to sign-in, not offer a retry that cannot succeed. */
function endExpiredSession(path: string) {
  if (typeof window === 'undefined' || path.startsWith('/auth/')) return;
  if (!window.sessionStorage.getItem(SESSION_KEY)) return;
  window.sessionStorage.removeItem(SESSION_KEY);
  window.location.hash = '';
  window.location.reload();
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
  if (!response.ok) {
    if (response.status === 401) endExpiredSession(path);
    const body = (await response.json().catch(() => null)) as ErrorPayload | null;
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    const safeMessage =
      response.status >= 500 && (!message || message === 'Internal server error')
        ? 'CitiSphere is temporarily unavailable. Please try again.'
        : message;
    throw new ApiRequestError(
      safeMessage || 'CitiSphere could not complete this request. Please try again.',
      response.status,
      body?.retryAfterSeconds,
    );
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.text();
  if (!payload) return undefined as T;
  return JSON.parse(payload) as T;
}

export function api<T>(path: string, options: RequestInit = {}) {
  return request<T>(path, options);
}

function assignment(entry: SessionUser['roles'][number]): ApiAssignment {
  const scope = entry.scope === 'ORGANIZATION' ? 'ORGANIZATION' : entry.scope === 'SELF' ? 'SELF' : 'DEPARTMENT';
  return {
    role: entry.role,
    scope,
    departmentId: entry.departmentId ?? null,
    executivePosition: entry.role === 'EXECUTIVE' ? (scope === 'DEPARTMENT' ? 'DEPARTMENT_HEAD' : 'CEO') : null,
  };
}

function compatibleSession(user: SessionUser): ApiSession {
  return {
    accessToken: 'secure-cookie-session',
    refreshToken: '',
    expiresIn: '7d',
    user: {
      userId: user.id,
      employeeId: user.employeeId || null,
      email: user.email,
      organizationSlug: user.organizationSlug,
      assignments: user.roles.map(assignment),
    },
  };
}

export async function apiLogin(email: string, password: string, organizationSlug: string) {
  const result = await request<{
    user?: SessionUser;
    mfaRequired?: boolean;
    challengeToken?: string;
    expiresAt?: string;
    resendAvailableAt?: string;
  }>('/auth/login', { method: 'POST', body: JSON.stringify({ organizationSlug, email, password }) });
  if (result.mfaRequired && result.challengeToken && result.expiresAt && result.resendAvailableAt)
    return {
      mfaRequired: true,
      challengeToken: result.challengeToken,
      expiresAt: result.expiresAt,
      resendAvailableAt: result.resendAvailableAt,
    } as MfaChallenge;
  if (!result.user) throw new Error('CitiSphere could not establish a session');
  return compatibleSession(result.user);
}

export async function apiVerifyMfa(challengeToken: string, code: string) {
  const result = await request<{ user: SessionUser }>('/auth/login/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
  });
  return compatibleSession(result.user);
}

export const apiResendLoginOtp = (challengeToken: string) =>
  request<MfaChallenge>('/auth/login/resend', {
    method: 'POST',
    body: JSON.stringify({ challengeToken }),
  });

export const apiAccountSecurityStatus = () => request<AccountSecurityStatus>('/auth/mfa');

export type EmailVerificationRequest =
  | ({ alreadyVerified: true; emailVerifiedAt: string; message: string } & Partial<OtpChallengeResponse>)
  | ({ alreadyVerified: false } & OtpChallengeResponse);

export const apiRequestEmailVerification = () =>
  request<EmailVerificationRequest>('/auth/email-verification/request', { method: 'POST', body: '{}' });

export const apiResendEmailVerification = (challengeToken: string) =>
  request<OtpChallengeResponse>('/auth/email-verification/resend', {
    method: 'POST',
    body: JSON.stringify({ challengeToken }),
  });

export const apiVerifyEmail = (challengeToken: string, code: string) =>
  request<{ alreadyVerified: false; emailVerifiedAt: string; message: string }>('/auth/email-verification/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
  });

export const apiRequestPasswordResetOtp = (organizationSlug: string, email: string) =>
  request<OtpChallengeResponse>('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ organizationSlug, email }),
  });

export const apiResendPasswordResetOtp = (challengeToken: string) =>
  request<OtpChallengeResponse>('/auth/password-reset/resend', {
    method: 'POST',
    body: JSON.stringify({ challengeToken }),
  });

export const apiVerifyPasswordResetOtp = (challengeToken: string, code: string) =>
  request<{ resetToken: string; expiresAt: string }>('/auth/password-reset/verify', {
    method: 'POST',
    body: JSON.stringify({ challengeToken, code }),
  });

export const apiCompletePasswordReset = (token: string, password: string) =>
  request<{ message: string }>('/auth/password-reset/complete', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });

function metricValue(summary: DashboardSummary, label: string) {
  return summary.metrics.find((item) => item.label.toLowerCase().includes(label))?.value ?? '0';
}

function dashboardCompatibility(summary: DashboardSummary): ApiDashboard {
  const active = metricValue(summary, 'active workforce');
  const leave = metricValue(summary, 'leave approval');
  const lifecycle = metricValue(summary, 'lifecycle');
  const metrics: Record<string, number | string | null> =
    summary.role === 'EMPLOYEE'
      ? {
          availableLeave: summary.personal?.availableLeaveDays ?? 0,
          pendingRequests: summary.personal?.pendingLeaveRequests ?? 0,
          goalProgress: summary.personal?.goalProgress ?? 0,
          activeGoals: summary.personal?.activeGoals ?? 0,
          learningProgress: summary.personal?.learningProgress ?? 0,
          attendanceStatus: summary.personal?.attendanceStatus ?? 'NOT_STARTED',
        }
      : summary.role === 'EXECUTIVE'
        ? {
            headcount: active,
            openRoles: summary.responsibility?.openRoles ?? 0,
            pendingApprovals: summary.responsibility?.pendingApprovals ?? leave,
            lifecycleTasks: summary.responsibility?.lifecycleTasks ?? lifecycle,
          }
        : {
            activeEmployees: active,
            pendingLeave: leave,
            onboarding: summary.responsibility?.onboardingPlans ?? lifecycle,
            openRequisitions: summary.responsibility?.openRoles ?? 0,
            overdueReviews: summary.responsibility?.openReviews ?? 0,
          };
  return {
    workspace: summary.role,
    metrics,
    actions: summary.actions.map((action) => action.title),
    personal: summary.personal,
    responsibility: summary.responsibility,
  };
}

export async function apiGet<T>(path: string, _accessToken = ''): Promise<T> {
  void _accessToken;
  if (path === '/dashboard' || path.startsWith('/dashboard?'))
    return dashboardCompatibility(await request<DashboardSummary>('/dashboard')) as T;
  if (path === '/notifications') {
    const rows = await request<Array<{ status: string; createdAt: string }>>('/notifications');
    return rows.map((item) => ({ ...item, readAt: item.status === 'READ' ? item.createdAt : null })) as T;
  }
  if (path === '/me')
    return { employee: await request<{ firstName: string; lastName: string; jobTitle: string }>('/profile/me') } as T;
  if (path === '/organization/branding') return request<T>('/organization/branding');
  return request<T>(path);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, _accessToken?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (_accessToken && path.startsWith('/platform/')) headers.set('Authorization', `Bearer ${_accessToken}`);
  return request<T>(path, { ...options, headers });
}

type DocumentUpload = { file: File; title: string; category: string; employeeId?: string };

/** Sends the file itself as the request body, so the browser streams it instead of encoding it into JSON. */
export function apiUploadDocument<T>({ file, title, category, employeeId }: DocumentUpload) {
  const query = new URLSearchParams({ title, category, fileName: file.name });
  if (employeeId) query.set('employeeId', employeeId);
  return request<T>(`/documents/upload?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
}

export const apiForgotPassword = (organizationSlug: string, email: string) =>
  request<{ message: string; resetUrl?: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ organizationSlug, email }),
  });
export const apiInvitation = (token: string) =>
  request<{ email: string; firstName: string; organization: { name: string; primaryColor: string } }>(
    `/auth/invitations/${encodeURIComponent(token)}`,
  );
export const apiActivate = (token: string, password: string) =>
  request<{ activated: true; organizationSlug: string; email: string }>('/auth/activate', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
export const apiResetPassword = (token: string, password: string) =>
  request<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
export const apiFileUrl = (path: string) => `${API_BASE}${path}`;

export function storeSession(session: ApiSession, remember = false) {
  window.sessionStorage.setItem('citisphere-api-session', JSON.stringify(session));
  if (remember) window.localStorage.setItem('citisphere-remembered-email', session.user.email);
}

export function clearStoredSession() {
  window.sessionStorage.removeItem(SESSION_KEY);
}

export function restoreSession() {
  try {
    const saved = window.sessionStorage.getItem('citisphere-api-session');
    return saved ? (JSON.parse(saved) as ApiSession) : null;
  } catch {
    return null;
  }
}
