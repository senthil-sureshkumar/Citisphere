import type { accounts } from './accounts';

/** The screens the CSS guards walk through (screenshot comparison and the !important audit). */
export type Screen = [name: string, account: keyof typeof accounts | null, path: string];

function slug(label: string) {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const screens: Screen[] = [
  ['public-home', null, '/'],
  ['account-activation', null, '/activate?token=visual-baseline'],
  ['hr-overview', 'hr', '/#workspace/hr/hr-overview'],
  ['hr-people', 'hr', '/#workspace/hr/people'],
  ['hr-recruitment', 'hr', '/#workspace/hr/recruitment'],
  ['hr-planning', 'hr', '/#workspace/hr/planning'],
  ['hr-talent', 'hr', '/#workspace/hr/Talent'],
  ['employee-home', 'employee', '/#workspace/employee/home'],
  ['employee-leave', 'employee', '/#workspace/employee/leave'],
  ['executive-overview', 'organizationExecutive', '/#workspace/executive/CEO/executive-overview'],
  ...[
    'Onboarding',
    'Attendance & Leave',
    'Assets & Expenses',
    'Payroll & Compensation',
    'HR Operations',
    'Employee Relations',
    'Policies & Compliance',
    'Engagement',
    'Offboarding',
  ].map((label): [string, 'hr', string] => [`hr-${slug(label)}`, 'hr', `/#workspace/hr/${label}`]),
  ...[
    'Security',
    'Goals',
    'Performance',
    'Learning',
    'Documents',
    'Requests',
    'Policies',
    'My Expenses',
    'My Assets',
  ].map((label): [string, 'employee', string] => [
    `employee-${slug(label)}`,
    'employee',
    `/#workspace/employee/${label}`,
  ]),
];

export const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];
