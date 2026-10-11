import {
  Activity,
  Award,
  BarChart3,
  BadgeDollarSign,
  Bell,
  BriefcaseBusiness,
  Building2,
  CircleHelp,
  Clock3,
  FileBarChart,
  Files,
  GraduationCap,
  Headphones,
  HeartPulse,
  History,
  Laptop,
  LayoutDashboard,
  MessageSquare,
  Plane,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserCircle,
  UserMinus,
  UserPlus,
  UserSearch,
  Users,
  WalletCards,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

import type { RoleName } from './workspace-role';
export type NavGroup = { label: string; items: string[] };
export type Profile = {
  name: string;
  initials: string;
  position: string;
  title: string;
  subtitle: string;
};
type ProfilePresentation = Omit<Profile, 'name' | 'initials'>;

export const roleProfiles: Record<RoleName, ProfilePresentation> = {
  Employee: {
    position: 'Employee',
    title: 'My Workspace',
    subtitle: 'Your work, growth, pay and wellbeing in one private space.',
  },
  HR: {
    position: 'People Operations',
    title: 'People Operations Center',
    subtitle: 'Operate the employee lifecycle and turn workforce signals into action.',
  },
  Executive: {
    position: 'Executive',
    title: 'Strategic Workforce Briefing',
    subtitle: 'Workforce health, talent and planning decisions across your authorized scope.',
  },
};

export const executivePersonas: Record<string, ProfilePresentation> = {
  CEO: roleProfiles.Executive,
  CFO: {
    position: 'Chief Financial Officer',
    title: 'Workforce Financial Briefing',
    subtitle: 'Workforce headcount, hiring and plan variance within your authorized scope.',
  },
  CTO: {
    position: 'Chief Technology Officer',
    title: 'Technology Workforce Briefing',
    subtitle: 'Technical capacity, skills and hiring within your authorized scope.',
  },
  'Department Head': {
    position: 'Department Executive',
    title: 'Department Workforce Briefing',
    subtitle: 'Workforce intelligence and planning inside your authorized department.',
  },
};

export const navGroups: Record<RoleName, NavGroup[]> = {
  Employee: [
    {
      label: 'My Workspace',
      items: [
        'Home',
        'My Profile',
        'Attendance',
        'Leave',
        'Goals & Performance',
        'Analytics & Learning',
        'Payroll & Documents',
        'Requests & Activity',
      ],
    },
  ],
  HR: [
    {
      label: 'My Workspace',
      items: [
        'Home',
        'My Profile',
        'Attendance',
        'Leave',
        'Goals & Performance',
        'Analytics & Learning',
        'Payroll & Documents',
        'Requests & Activity',
      ],
    },
    {
      label: 'HR Workspace',
      items: [
        'HR Overview',
        'People',
        'Talent',
        'Operations',
        'Workforce Intelligence',
        'Insights & Reports',
        'Planning',
        'Administration',
      ],
    },
  ],
  Executive: [
    {
      label: 'My Workspace',
      items: [
        'Home',
        'My Profile',
        'Attendance',
        'Leave',
        'Goals & Performance',
        'Analytics & Learning',
        'Payroll & Documents',
        'Requests & Activity',
      ],
    },
    {
      label: 'Executive Workspace',
      items: [
        'Executive Overview',
        'Workforce',
        'Departments',
        'Insights',
        'Scenarios',
        'Workforce Plans',
        'Recruitment Demand',
        'Reports',
      ],
    },
  ],
};

export const personalNavigation = {
  Employee: [
    'Home',
    'My Profile',
    'Attendance',
    'Leave',
    'Goals & Performance',
    'Analytics & Learning',
    'Payroll & Documents',
    'Requests & Activity',
  ],
  Shared: [
    'Home',
    'My Profile',
    'Attendance',
    'Leave',
    'Goals & Performance',
    'Analytics & Learning',
    'Payroll & Documents',
    'Requests & Activity',
  ],
};

export const icons: Record<string, LucideIcon> = {
  Home: LayoutDashboard,
  Overview: LayoutDashboard,
  'My Profile': UserCircle,
  Analytics: BarChart3,
  'My Analytics': BarChart3,
  People: Users,
  Recruitment: UserSearch,
  Onboarding: UserPlus,
  Attendance: Clock3,
  'Attendance & Leave': Clock3,
  Leave: Plane,
  Goals: Target,
  Performance: Award,
  Learning: GraduationCap,
  'Pay & Benefits': WalletCards,
  Payroll: WalletCards,
  'Payroll & Compensation': BadgeDollarSign,
  Documents: Files,
  Requests: MessageSquare,
  Engagement: HeartPulse,
  'Workforce Planning': Workflow,
  Offboarding: UserMinus,
  'HR Operations': Headphones,
  Reports: FileBarChart,
  'My Space': UserCircle,
  'My Attendance': Clock3,
  'My Leave': Plane,
  'My Goals': Target,
  'My Performance': Award,
  'My Learning': GraduationCap,
  'My Pay & Benefits': WalletCards,
  'My Payroll': WalletCards,
  'My Documents': Files,
  'My Requests': MessageSquare,
  'My Team': Users,
  Workforce: Users,
  Departments: Building2,
  Talent: Sparkles,
  Compensation: WalletCards,
  Hiring: BriefcaseBusiness,
  Experience: HeartPulse,
  'Scenario Planning': SlidersHorizontal,
  'Risk & Forecasting': ShieldAlert,
  'Employee Relations': MessageSquare,
  'Policies & Compliance': ShieldAlert,
  Policies: ShieldAlert,
  'Organization Structure': Building2,
  Workload: Activity,
  'Audit Logs': History,
  Settings: Settings2,
  'Company Access': UserPlus,
  'My Expenses': WalletCards,
  'My Assets': Laptop,
  'Assets & Expenses': Laptop,
  Security: ShieldAlert,
  Notifications: Bell,
  'Help center': CircleHelp,
  'My Work': Workflow,
  'Time & Leave': Clock3,
  Growth: Target,
  Services: MessageSquare,
  'Time & Pay': Clock3,
  Operations: Workflow,
  Planning: SlidersHorizontal,
  Intelligence: Activity,
  Administration: Settings2,
  Insights: Activity,
  Scenarios: SlidersHorizontal,
  'Workforce Plans': Workflow,
  'Goals & Performance': Target,
  'Analytics & Learning': BarChart3,
  'Payroll & Documents': WalletCards,
  'Requests & Activity': MessageSquare,
  'HR Overview': LayoutDashboard,
  'Workforce Intelligence': Activity,
  'Insights & Reports': FileBarChart,
  'Recruitment Demand': BriefcaseBusiness,
};

export function searchItemsFor(role: RoleName, lens: 'personal' | 'role' = 'role') {
  const groups =
    role === 'Employee'
      ? navGroups[role]
      : navGroups[role].filter((group, index) => (lens === 'personal' ? index === 0 : index > 0));
  return groups.flatMap((group) =>
    group.items.map((view) => ({ title: view, subtitle: group.label, type: 'Page', target: view })),
  );
}
