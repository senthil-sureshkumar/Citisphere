import type { RoleName } from './workspace-role';

export const personalSecondaryRoutes: Record<RoleName, string[]> = {
  Employee: [
    'Security',
    'Goals',
    'Performance',
    'Learning',
    'Documents',
    'Requests',
    'Policies',
    'My Expenses',
    'My Assets',
  ],
  HR: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
  Executive: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
};

export const hrSecondaryRoutes = [
  'Recruitment',
  'Onboarding',
  'Attendance & Leave',
  'Assets & Expenses',
  'Payroll & Compensation',
  'HR Operations',
  'Employee Relations',
  'Policies & Compliance',
  'Engagement',
  'Offboarding',
];
