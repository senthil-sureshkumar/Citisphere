export type ProductRole = 'Employee' | 'HR' | 'Executive';

export type FeatureDefinition = {
  id: string;
  label: string;
  route: string;
  roles: ProductRole[];
  navigation: 'personal' | 'people' | 'operations' | 'growth' | 'governance' | 'planning';
  permission: string;
  api: string[];
  status: 'live';
};

export const featureRegistry: FeatureDefinition[] = [
  {
    id: 'work',
    label: 'My Work',
    route: 'my-work',
    roles: ['Employee', 'HR', 'Executive'],
    navigation: 'personal',
    permission: 'authenticated',
    api: ['/dashboard/work-items'],
    status: 'live',
  },
  {
    id: 'profile',
    label: 'My Profile',
    route: 'my-profile',
    roles: ['Employee', 'HR', 'Executive'],
    navigation: 'personal',
    permission: 'self',
    api: ['/profile/me', '/people/:id'],
    status: 'live',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    route: 'attendance',
    roles: ['Employee'],
    navigation: 'personal',
    permission: 'self',
    api: ['/workforce/attendance'],
    status: 'live',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    route: 'analytics',
    roles: ['Employee'],
    navigation: 'personal',
    permission: 'self',
    api: [
      '/profile/me',
      '/workforce/attendance',
      '/leave/balances',
      '/leave/requests',
      '/talent/goals',
      '/talent/reviews',
      '/talent/courses',
    ],
    status: 'live',
  },
  {
    id: 'my-analytics',
    label: 'My Analytics',
    route: 'my-analytics',
    roles: ['HR', 'Executive'],
    navigation: 'personal',
    permission: 'self',
    api: [
      '/profile/me',
      '/workforce/attendance',
      '/leave/balances',
      '/leave/requests',
      '/talent/goals',
      '/talent/reviews',
      '/talent/courses',
    ],
    status: 'live',
  },
  {
    id: 'my-attendance',
    label: 'My Attendance',
    route: 'my-attendance',
    roles: ['HR', 'Executive'],
    navigation: 'personal',
    permission: 'self',
    api: ['/workforce/attendance'],
    status: 'live',
  },
  {
    id: 'leave',
    label: 'Leave',
    route: 'leave',
    roles: ['Employee'],
    navigation: 'personal',
    permission: 'self',
    api: ['/leave/balances', '/leave/requests'],
    status: 'live',
  },
  {
    id: 'my-leave',
    label: 'My Leave',
    route: 'my-leave',
    roles: ['HR', 'Executive'],
    navigation: 'personal',
    permission: 'self',
    api: ['/leave/balances', '/leave/requests'],
    status: 'live',
  },
  {
    id: 'people',
    label: 'People',
    route: 'people',
    roles: ['HR'],
    navigation: 'people',
    permission: 'people.read.organization',
    api: ['/people', '/people/:id'],
    status: 'live',
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    route: 'recruitment',
    roles: ['HR'],
    navigation: 'people',
    permission: 'recruitment.manage',
    api: ['/recruitment/jobs', '/recruitment/applications'],
    status: 'live',
  },
  {
    id: 'onboarding',
    label: 'Onboarding',
    route: 'onboarding',
    roles: ['HR'],
    navigation: 'people',
    permission: 'lifecycle.manage',
    api: ['/workforce/lifecycle/plans'],
    status: 'live',
  },
  {
    id: 'offboarding',
    label: 'Offboarding',
    route: 'offboarding',
    roles: ['HR'],
    navigation: 'people',
    permission: 'lifecycle.manage',
    api: ['/workforce/lifecycle/plans'],
    status: 'live',
  },
  {
    id: 'requests',
    label: 'Requests',
    route: 'requests',
    roles: ['Employee', 'HR'],
    navigation: 'operations',
    permission: 'requests.read.scope',
    api: ['/service-requests'],
    status: 'live',
  },
  {
    id: 'my-requests',
    label: 'My Requests',
    route: 'my-requests',
    roles: ['HR', 'Executive'],
    navigation: 'personal',
    permission: 'self',
    api: ['/service-requests'],
    status: 'live',
  },
  {
    id: 'performance',
    label: 'Performance',
    route: 'performance',
    roles: ['Employee', 'HR', 'Executive'],
    navigation: 'growth',
    permission: 'performance.read.scope',
    api: ['/talent/goals', '/talent/reviews'],
    status: 'live',
  },
  {
    id: 'learning',
    label: 'Learning',
    route: 'learning',
    roles: ['Employee', 'HR'],
    navigation: 'growth',
    permission: 'learning.read.scope',
    api: ['/talent/courses'],
    status: 'live',
  },
  {
    id: 'documents',
    label: 'Documents',
    route: 'documents',
    roles: ['Employee', 'HR'],
    navigation: 'governance',
    permission: 'documents.read.scope',
    api: ['/workforce/documents'],
    status: 'live',
  },
  {
    id: 'company-access',
    label: 'Company Access',
    route: 'company-access',
    roles: ['HR'],
    navigation: 'governance',
    permission: 'invitations.manage',
    api: ['/invitations'],
    status: 'live',
  },
];

const byLabel = new Map(featureRegistry.map((feature) => [feature.label, feature]));
const byRoute = new Map(featureRegistry.map((feature) => [feature.route, feature]));

export function routeForView(view: string) {
  return (
    byLabel.get(view)?.route ??
    view
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
}

export function viewFromRoute(route: string, validViews: string[]) {
  const legacy = validViews.find((view) => view === route);
  if (legacy) return legacy;
  const registered = byRoute.get(route)?.label;
  if (registered && validViews.includes(registered)) return registered;
  return validViews.find((view) => routeForView(view) === route) ?? '';
}
