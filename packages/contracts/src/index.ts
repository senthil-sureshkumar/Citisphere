export type RoleCode = 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
export type ScopeType = 'SELF' | 'DIRECT_REPORTS' | 'DEPARTMENT' | 'ORGANIZATION';

export interface SessionUser {
  id: string;
  organizationId: string;
  organizationSlug: string;
  email: string;
  employeeId: string;
  displayName: string;
  roles: Array<{ role: RoleCode; scope: ScopeType; departmentId?: string | null }>;
}

export interface ApiSession { user: SessionUser }

export interface DashboardSummary {
  greeting: string;
  role: RoleCode;
  metrics: Array<{ label: string; value: string; detail: string; tone: 'blue' | 'green' | 'orange' }>;
  actions: Array<{ id: string; title: string; detail: string; href: string }>;
}

