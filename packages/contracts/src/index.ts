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

export interface ApiSession {
  user: SessionUser;
}

export interface DashboardSummary {
  greeting: string;
  role: RoleCode;
  metrics: Array<{ label: string; value: string; detail: string; tone: 'blue' | 'green' | 'orange' }>;
  actions: Array<{ id: string; title: string; detail: string; href: string }>;
  personal?: {
    attendanceStatus: 'NOT_STARTED' | 'CHECKED_IN' | 'COMPLETE';
    checkedInAt: string | null;
    workedMinutes: number;
    availableLeaveDays: number;
    pendingLeaveRequests: number;
    goalProgress: number;
    activeGoals: number;
    learningMinutes: number;
    learningProgress: number;
    latestPayDate: string | null;
  };
  responsibility?: {
    people: number;
    departments: number;
    pendingApprovals: number;
    lifecycleTasks: number;
    openRoles: number;
    onboardingPlans: number;
    offboardingPlans: number;
    openReviews: number;
    attendanceRecordedToday: number;
    onLeaveToday: number;
    applications: number;
    screening: number;
    interviews: number;
    offers: number;
  };
}
