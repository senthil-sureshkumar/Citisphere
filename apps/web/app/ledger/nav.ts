import {
  Building2,
  BriefcaseBusiness,
  Clock3,
  FileBarChart,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  Plane,
  Settings2,
  SlidersHorizontal,
  Target,
  UserRound,
  Users,
  WalletCards,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { routeForView } from '../feature-registry';
import type { WorkspaceRole } from './session';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** True while the page still lives in the classic workspace (a full page navigation, not a route in /app). */
  classic?: boolean;
  /** Pathname prefix that marks this item as current. */
  prefix?: string;
};

/**
 * Address of a view in the classic workspace for the signed-in role. The classic workspace reads the role from the
 * address, so a link built for HR would open the HR workspace for an executive. Executives are addressed by persona;
 * the redesigned pages do not know a persona yet, so they use the classic default, CEO.
 */
export const classicViewHref = (role: WorkspaceRole, view: string) =>
  role === 'Executive'
    ? `/#workspace/executive/CEO/${routeForView(view)}`
    : `/#workspace/${role.toLowerCase()}/${routeForView(view)}`;

const page = (label: string, path: string, icon: LucideIcon): NavItem => ({
  label,
  icon,
  href: `/app/${path}`,
  prefix: `/app/${path}`,
});

/** HR navigation from the approved information architecture. Every item is a page under /app. */
export const hrNav: NavItem[] = [
  { label: 'Overview', href: '/app', icon: LayoutDashboard },
  page('People', 'people', Users),
  page('Time & leave', 'time-leave', Clock3),
  page('Performance', 'performance', Target),
  page('Hiring', 'hiring', BriefcaseBusiness),
  page('Pay & benefits', 'pay-benefits', WalletCards),
  page('Decisions', 'decisions', Workflow),
  page('Reports', 'reports', FileBarChart),
  page('Settings', 'settings', Settings2),
];

/** An employee's own workspace: every item is about the signed-in person. */
export const employeeNav: NavItem[] = [
  { label: 'Overview', href: '/app', icon: LayoutDashboard },
  page('My profile', 'profile', UserRound),
  page('Attendance', 'attendance', Clock3),
  page('Leave', 'leave', Plane),
  page('Goals & reviews', 'goals', Target),
  page('Learning', 'learning', GraduationCap),
  page('Pay & documents', 'pay', WalletCards),
  page('Requests', 'requests', Inbox),
];

/** Executives work from aggregates and decisions; the items match what the API lets an executive read. */
export const executiveNav: NavItem[] = [
  { label: 'Overview', href: '/app', icon: LayoutDashboard },
  page('Decisions', 'decisions', Workflow),
  page('Workforce', 'workforce', Users),
  page('Departments', 'departments', Building2),
  page('Insights', 'insights', Lightbulb),
  page('Scenarios', 'scenarios', SlidersHorizontal),
  page('Hiring demand', 'hiring-demand', BriefcaseBusiness),
  page('Reports', 'reports', FileBarChart),
];

export const navForRole = (role: WorkspaceRole): NavItem[] =>
  role === 'HR' ? hrNav : role === 'Executive' ? executiveNav : employeeNav;

export const personalWorkspaceHref = (role: 'HR' | 'Executive') =>
  `/#workspace/${role.toLowerCase()}/${routeForView('Home')}`;
