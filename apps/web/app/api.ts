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

export type ApiDashboard = {
  workspace: 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
  metrics?: Record<string, number | string | null>;
  employee?: { firstName: string; lastName: string; jobTitle: string };
  unreadNotifications?: number;
  leave?: Array<{ entitled: string; used: string; pending: string; leaveType: { name: string } }>;
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
type ErrorPayload = { message?: string | string[] };

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ErrorPayload | null;
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new Error(message || `CitiSphere request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function api<T>(path: string, options: RequestInit = {}) {
  return request<T>(path, options);
}

function assignment(entry: SessionUser['roles'][number]): ApiAssignment {
  const scope = entry.scope === 'ORGANIZATION' ? 'ORGANIZATION' : entry.scope === 'SELF' ? 'SELF' : 'DEPARTMENT';
  return { role: entry.role, scope, departmentId: entry.departmentId ?? null, executivePosition: entry.role === 'EXECUTIVE' ? (scope === 'DEPARTMENT' ? 'DEPARTMENT_HEAD' : 'CEO') : null };
}

function compatibleSession(user: SessionUser): ApiSession {
  return { accessToken: 'secure-cookie-session', refreshToken: '', expiresIn: '7d', user: { userId: user.id, employeeId: user.employeeId || null, email: user.email, organizationSlug: user.organizationSlug, assignments: user.roles.map(assignment) } };
}

export async function apiLogin(email: string, password: string, organizationSlug = 'northstar-labs') {
  const result = await request<{ user: SessionUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ organizationSlug, email, password }) });
  return compatibleSession(result.user);
}

function metricValue(summary: DashboardSummary, label: string) {
  return summary.metrics.find((item) => item.label.toLowerCase().includes(label))?.value ?? '0';
}

function dashboardCompatibility(summary: DashboardSummary): ApiDashboard {
  const active = metricValue(summary, 'active workforce');
  const leave = metricValue(summary, 'leave approval');
  const lifecycle = metricValue(summary, 'lifecycle');
  return { workspace: summary.role, metrics: summary.role === 'EXECUTIVE' ? { headcount: active, openRoles: 0, goalProgress: 0, engagementScore: null } : { activeEmployees: active, pendingLeave: leave, onboarding: lifecycle, openRequisitions: 0, overdueReviews: 0 } };
}

export async function apiGet<T>(path: string, _accessToken = ''): Promise<T> {
  if (path.startsWith('/dashboard')) return dashboardCompatibility(await request<DashboardSummary>('/dashboard')) as T;
  if (path === '/notifications') {
    const rows = await request<Array<{ status: string; createdAt: string }>>('/notifications');
    return rows.map((item) => ({ ...item, readAt: item.status === 'READ' ? item.createdAt : null })) as T;
  }
  if (path === '/me') return { employee: await request<{ firstName: string; lastName: string; jobTitle: string }>('/profile/me') } as T;
  if (path === '/organization/branding') return { name: 'Northstar Labs', primaryColor: '#568e68' } as T;
  if (path === '/organization/departments') return request<T>('/people/departments');
  if (path === '/invitations') return [] as T;
  return request<T>(path);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, _accessToken?: string): Promise<T> {
  if (path.startsWith('/platform/')) throw new Error('Platform administration will be connected in the production provisioning milestone.');
  if (path === '/organization/departments') return request<T>('/people/departments', options);
  return request<T>(path, options);
}

export const apiForgotPassword = async (_organizationSlug: string, _email: string) => ({ message: 'Password recovery email delivery will be enabled when production SMTP is configured.' });
export const apiInvitation = async (_token: string) => { throw new Error('Open the original activation link supplied by your organization.'); };
export const apiActivate = (token: string, password: string) => request<{ activated: true; organizationSlug: string; email: string }>('/auth/activate', { method: 'POST', body: JSON.stringify({ token, password }) });
export const apiResetPassword = async (_token: string, _password: string) => { throw new Error('Password reset will be enabled with the production email service.'); };

export function storeSession(session: ApiSession, remember = false) {
  window.sessionStorage.setItem('citisphere-api-session', JSON.stringify(session));
  if (remember) window.localStorage.setItem('citisphere-remembered-email', session.user.email);
}

export function restoreSession() {
  try { const saved = window.sessionStorage.getItem('citisphere-api-session'); return saved ? JSON.parse(saved) as ApiSession : null; }
  catch { return null; }
}
