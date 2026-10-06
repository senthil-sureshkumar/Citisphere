'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  ArrowUpRight,
  Award,
  BadgeDollarSign,
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileBarChart,
  Files,
  History,
  GraduationCap,
  Headphones,
  HeartPulse,
  Laptop,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Plane,
  RefreshCw,
  Search,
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
  X,
  type LucideIcon,
} from 'lucide-react';
import { ApiDashboard, ApiSession, apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';
import { routeForView, viewFromRoute } from './feature-registry';
import { RoleOverview, StrategicPreviewPage } from './role-overview';

const workflowLoading = () => (
  <div className="connected-empty">
    <span className="live-spinner" />
    <b>Loading workspace module</b>
  </div>
);
const LiveWorkflowPage = dynamic(() => import('./live-workflows').then((module) => module.LiveWorkflowPage), {
  loading: workflowLoading,
});
const ScenarioPlanningPage = dynamic(
  () => import('./scenario-planning').then((module) => module.ScenarioPlanningPage),
  { loading: workflowLoading },
);
const WorkforcePlanningPage = dynamic(
  () => import('./workforce-planning').then((module) => module.WorkforcePlanningPage),
  { loading: workflowLoading },
);

type RoleName = 'Employee' | 'HR' | 'Executive';
type Feature = {
  summary: string;
  stats: [string, string, string][];
  flows: string[];
  capabilities: string[];
  records: string[];
};
type NavGroup = { label: string; items: string[] };
type DemoEvent = { view: string; title: string; status: string; time: string };
type DrawerItem = { title: string; kind: 'action' | 'capability' | 'record'; view: string };
type Profile = {
  name: string;
  initials: string;
  position: string;
  scope: string;
  title: string;
  subtitle: string;
  metrics: [string, string, string][];
  actions: string[];
};
type DashboardPanel = 'actions' | 'metrics' | 'analytics' | 'lifecycle' | 'lenses' | 'modules';

const roleProfiles: Record<RoleName, Profile> = {
  Employee: {
    name: 'Olivia Carter',
    initials: 'OC',
    position: 'Product Designer',
    scope: 'Employee • Personal access',
    title: 'My Workspace',
    subtitle: 'Your work, growth, pay and wellbeing in one private space.',
    metrics: [
      ['Goal progress', '72%', '+8%'],
      ['Leave balance', '14 days', 'Available'],
      ['Learning', '18h', '+3h'],
      ['Review readiness', '4 of 5', 'On track'],
    ],
    actions: [
      'Complete quarterly reflection',
      'Submit September leave request',
      'Continue accessibility learning path',
    ],
  },
  HR: {
    name: 'Maya Bennett',
    initials: 'MB',
    position: 'Director of People',
    scope: 'HR • Organization access',
    title: 'People Operations Center',
    subtitle: 'Operate the complete employee lifecycle and turn people signals into action.',
    metrics: [
      ['Active workforce', '1,248', '+4.2%'],
      ['Open positions', '38', '8 urgent'],
      ['Payroll readiness', '96%', 'On track'],
      ['Engagement index', '74', '+3 pts'],
    ],
    actions: ['12 performance reviews are due', '6 onboarding cases need documents', 'Payroll inputs close tomorrow'],
  },
  Executive: {
    name: 'Elena Brooks',
    initials: 'EB',
    position: 'Chief Executive Officer',
    scope: 'CEO • Whole-organization access',
    title: 'Strategic Workforce Briefing',
    subtitle: 'Enterprise workforce health, cost, talent and risk across the organization.',
    metrics: [
      ['Headcount', '1,248', '+4.2%'],
      ['Workforce cost', '₹18.4Cr', '72% budget'],
      ['Critical talent risk', 'Medium', '-4 cases'],
      ['Productivity index', '78', '+5 pts'],
    ],
    actions: ['Approve Q3 workforce plan', 'Review Engineering workload risk', 'Open succession coverage briefing'],
  },
};

const executivePersonas: Record<string, Profile> = {
  CEO: roleProfiles.Executive,
  CFO: {
    name: 'David Miller',
    initials: 'DM',
    position: 'Chief Financial Officer',
    scope: 'CFO • Whole-organization financial access',
    title: 'Workforce Financial Briefing',
    subtitle: 'Northstar workforce cost, compensation, hiring investment and plan variance in one view.',
    metrics: [
      ['Workforce cost', '₹18.4Cr', '72% budget'],
      ['Payroll trend', '₹1.53Cr', 'This month'],
      ['Hiring investment', '₹86L', 'On plan'],
      ['Cost forecast', '₹24.7Cr', 'FY 2026'],
    ],
    actions: ['Review Q4 workforce-cost forecast', 'Approve compensation scenario', 'Compare department plan variance'],
  },
  CTO: {
    name: 'Marcus Reed',
    initials: 'MR',
    position: 'Chief Technology Officer',
    scope: 'CTO • Whole-organization technology access',
    title: 'Technology Workforce Briefing',
    subtitle: 'Technical capacity, critical skills, engineering hiring and delivery risk across Northstar Labs.',
    metrics: [
      ['Technology workforce', '518', '42% of org'],
      ['Critical skill coverage', '81%', '+5 pts'],
      ['Engineering vacancies', '18', '5 urgent'],
      ['Delivery capacity', '76', '+4 pts'],
    ],
    actions: ['Review AI skills coverage', 'Approve platform hiring plan', 'Open technology succession map'],
  },
  'Department Head': {
    name: 'Aaron Patel',
    initials: 'AP',
    position: 'Head of Engineering',
    scope: 'Department Head • Engineering employees only',
    title: 'Engineering Workforce Briefing',
    subtitle: 'Employees, delivery, talent and hiring inside your permitted Engineering department.',
    metrics: [
      ['Engineering people', '286', '+4.8%'],
      ['Goal delivery', '78%', '+6 pts'],
      ['Open roles', '12', '4 urgent'],
      ['Workload index', '71', 'Needs attention'],
    ],
    actions: ['Review team workload concentration', 'Approve 3 Engineering roles', 'Open department talent review'],
  },
};

const navGroups: Record<RoleName, NavGroup[]> = {
  Employee: [
    {
      label: 'My workspace',
      items: ['Home', 'My Profile', 'Attendance', 'Leave', 'Goals', 'Performance', 'Payroll', 'Documents', 'Requests'],
    },
    {
      label: 'Additional tools',
      items: ['My Work', 'Security', 'Learning', 'Pay & Benefits', 'My Expenses', 'My Assets', 'Policies'],
    },
  ],
  HR: [
    {
      label: 'My workspace',
      items: [
        'My Space',
        'My Profile',
        'Security',
        'My Work',
        'My Attendance',
        'My Leave',
        'My Goals',
        'My Performance',
        'My Learning',
        'My Payroll',
        'My Pay & Benefits',
        'My Expenses',
        'My Assets',
        'My Documents',
        'My Requests',
      ],
    },
    { label: 'Overview', items: ['Overview'] },
    { label: 'People', items: ['People', 'Attendance & Leave'] },
    { label: 'Talent', items: ['Recruitment', 'Onboarding', 'Offboarding', 'Performance', 'Engagement', 'Learning'] },
    {
      label: 'Operations',
      items: ['Payroll & Compensation', 'Assets & Expenses', 'Documents', 'HR Operations', 'Employee Relations'],
    },
    { label: 'Intelligence', items: ['Workforce', 'Workload', 'Scenarios', 'Workforce Plans', 'Reports'] },
    {
      label: 'Administration',
      items: ['Organization Structure', 'Policies & Compliance', 'Company Access', 'Audit Logs', 'Settings'],
    },
  ],
  Executive: [
    {
      label: 'My workspace',
      items: [
        'My Space',
        'My Profile',
        'Security',
        'My Work',
        'My Attendance',
        'My Leave',
        'My Goals',
        'My Performance',
        'My Learning',
        'My Payroll',
        'My Pay & Benefits',
        'My Expenses',
        'My Assets',
        'My Documents',
        'My Requests',
      ],
    },
    {
      label: 'Executive workspace',
      items: ['Overview', 'Workforce', 'Departments', 'Insights', 'Scenarios', 'Workforce Plans', 'Reports'],
    },
    {
      label: 'Additional live modules',
      items: [
        'My Team',
        'Talent',
        'Performance',
        'Experience',
        'Workload',
        'Payroll & Compensation',
        'Compensation',
        'Hiring',
        'Audit Logs',
        'Settings',
      ],
    },
  ],
};

const personalNavigation = {
  Employee: ['Home', 'My Profile', 'Attendance', 'Leave', 'Goals', 'Performance', 'Payroll', 'Documents', 'Requests'],
  Shared: [
    'My Space',
    'My Profile',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Payroll',
    'My Documents',
    'My Requests',
  ],
};

const roleNavigation: Record<'HR' | 'Executive', string[]> = {
  HR: ['Overview', 'People', 'Talent', 'Operations', 'Intelligence', 'Scenarios', 'Workforce Plans', 'Administration'],
  Executive: [
    'Overview',
    'Workforce',
    'Departments',
    'Insights',
    'Scenarios',
    'Workforce Plans',
    'Reports',
    'Payroll & Compensation',
  ],
};

function hubFor(role: RoleName, view: string) {
  const personal = role === 'Employee';
  if (view === 'Time & Leave')
    return {
      summary: 'Attendance, schedules, leave balances and time-away requests in one place.',
      items: personal ? ['Attendance', 'Leave'] : ['My Attendance', 'My Leave'],
    };
  if (view === 'Growth')
    return {
      summary: 'Goals, feedback, performance conversations and learning connected to your development.',
      items: personal ? ['Goals', 'Performance', 'Learning'] : ['My Goals', 'My Performance', 'My Learning'],
    };
  if (view === 'Services')
    return {
      summary: 'Documents, requests, expenses and assigned assets without searching across the platform.',
      items: personal
        ? ['Documents', 'Requests', 'My Expenses', 'My Assets']
        : ['My Documents', 'My Requests', 'My Expenses', 'My Assets'],
    };
  if (role === 'HR' && view === 'People')
    return {
      summary: 'Maintain employee records and resolve attendance or leave work that needs operational attention.',
      items: ['People', 'Attendance & Leave'],
    };
  if (role === 'HR' && view === 'Talent')
    return {
      summary: 'Move people from hiring and onboarding through performance, learning, engagement and transition.',
      items: ['Recruitment', 'Onboarding', 'Performance', 'Learning', 'Engagement', 'Offboarding'],
    };
  if (role === 'HR' && view === 'Operations')
    return {
      summary: 'Run payroll and workplace services from one operational queue.',
      items: ['Payroll & Compensation', 'Assets & Expenses', 'Documents', 'HR Operations', 'Employee Relations'],
    };
  if (role === 'HR' && view === 'Intelligence')
    return {
      summary: 'Understand the current workforce using governed records and exportable reports.',
      items: ['Workforce', 'Workload', 'Reports'],
    };
  if (role === 'HR' && view === 'Administration')
    return {
      summary: 'Manage organization structure, policy, access, audit history and configuration.',
      items: ['Organization Structure', 'Policies & Compliance', 'Company Access', 'Audit Logs', 'Settings'],
    };
  return null;
}

const icons: Record<string, LucideIcon> = {
  Home: LayoutDashboard,
  Overview: LayoutDashboard,
  'My Profile': UserCircle,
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
};

const hrFeatures: Record<string, Feature> = {
  People: {
    summary: 'The trusted employee system of record for every person, position and reporting relationship.',
    stats: [
      ['Employees', '1,248', '97.8% complete'],
      ['Departments', '24', '6 regions'],
      ['Documents expiring', '18', 'This month'],
    ],
    flows: ['Add employee', 'Change job or manager', 'Open organization chart'],
    capabilities: [
      'Employee profiles and employment history',
      'Jobs, departments, locations and reporting lines',
      'Skills, qualifications and emergency contacts',
      'Contracts, documents and employee status changes',
    ],
    records: [
      'Maya Bennett • Director of People • Active',
      'Aaron Patel • Head of Engineering • Active',
      'Jonas Lee • Customer Success Lead • Away',
    ],
  },
  Recruitment: {
    summary: 'Move approved roles from requisition to accepted offer with one visible hiring pipeline.',
    stats: [
      ['Open positions', '38', '8 urgent'],
      ['Candidates', '146', '62 active'],
      ['Time to hire', '31 days', '-4 days'],
    ],
    flows: ['Create requisition', 'Add candidate', 'Schedule interview'],
    capabilities: [
      'Job requisitions and approval routing',
      'Candidate pipeline and interview scheduling',
      'Scorecards, feedback and offer management',
      'Source, time-to-hire and cost-to-hire analytics',
    ],
    records: [
      'Senior Backend Engineer • 18 candidates • Interview',
      'People Partner • 9 candidates • Screening',
      'Regional Sales Lead • Offer awaiting approval',
    ],
  },
  Onboarding: {
    summary: 'Coordinate every document, account, device and conversation before a new hire starts.',
    stats: [
      ['Joining this month', '12', '4 this week'],
      ['Tasks complete', '87%', '+6 pts'],
      ['At risk', '2', 'Need documents'],
    ],
    flows: ['Start onboarding', 'Assign checklist', 'Request equipment'],
    capabilities: [
      'Document collection and verification',
      'IT, equipment and account provisioning',
      'Manager and buddy checklists',
      'Orientation, probation goals and progress tracking',
    ],
    records: [
      'Leah Wilson • Starts Aug 28 • 86%',
      'Rohan Patel • Starts Sep 02 • 64%',
      'Emma Taylor • Starts Sep 04 • 92%',
    ],
  },
  'Attendance & Leave': {
    summary: 'Manage attendance, schedules, holidays, leave and flexible work with clear policy controls.',
    stats: [
      ['Present today', '1,176', '94.2%'],
      ['Leave requests', '8', '3 pending'],
      ['Attendance alerts', '6', 'Review'],
    ],
    flows: ['Review leave', 'Manage shifts', 'Open attendance exceptions'],
    capabilities: [
      'Attendance and working-hour monitoring',
      'Shifts, schedules and holiday calendars',
      'Leave, work-from-home and overtime workflows',
      'Late arrival, absence and anomaly alerts',
    ],
    records: [
      'Annual leave • 4 requests • 2 pending',
      'Remote work • 3 requests • 1 pending',
      'Attendance exceptions • 6 cases • Review',
    ],
  },
  'Payroll & Compensation': {
    summary: 'Prepare accurate payroll inputs and manage compensation structures with transparent controls.',
    stats: [
      ['Payroll readiness', '96%', 'Closes tomorrow'],
      ['Monthly payroll', '₹1.53Cr', 'Within plan'],
      ['Pay equity gap', '2.8%', '-0.6 pts'],
    ],
    flows: ['Validate payroll', 'Start compensation cycle', 'Review pay equity'],
    capabilities: [
      'Salary structures, grades and bands',
      'Allowances, deductions, bonuses and incentives',
      'Payroll approvals, payslips and tax documents',
      'Compensation cycles and pay-equity analytics',
    ],
    records: [
      'August payroll • 96% validated',
      'Annual compensation review • Planning',
      'India tax declarations • 284 pending',
    ],
  },
  Performance: {
    summary: 'Run goals, reviews, feedback and calibration as one continuous performance process.',
    stats: [
      ['Cycle completion', '76%', '24 overdue'],
      ['Goals on track', '68%', '+6 pts'],
      ['Calibration', 'Sep 12', '42 leaders'],
    ],
    flows: ['Create review cycle', 'Open calibration', 'Start improvement plan'],
    capabilities: [
      'Company, team and individual goals',
      'Self, manager, peer and 360° reviews',
      'Calibration and development conversations',
      'Promotion recommendations and improvement plans',
    ],
    records: [
      'Quarterly performance cycle • 76%',
      'Manager calibration • Scheduled',
      'Executive talent review • Draft',
    ],
  },
  Learning: {
    summary: 'Build critical capabilities through learning paths, certifications and skill-gap planning.',
    stats: [
      ['Active learners', '816', '65.4%'],
      ['Completion', '82%', '+5 pts'],
      ['Expiring certificates', '14', 'This month'],
    ],
    flows: ['Create learning path', 'Assign training', 'Review skills gap'],
    capabilities: [
      'Course catalogue and learning assignments',
      'Certifications and mandatory compliance',
      'Skills assessments and learning paths',
      'Leadership programs and training budgets',
    ],
    records: [
      'Data privacy essentials • 92% complete',
      'Manager foundations • 84 enrolled',
      'Cloud certification • 14 renewals due',
    ],
  },
  Engagement: {
    summary: 'Listen continuously and connect employee sentiment to responsible, practical action.',
    stats: [
      ['Engagement index', '68', '-2 pts'],
      ['Survey response', '84%', '+7 pts'],
      ['Wellbeing risk', 'Medium', '3 teams'],
    ],
    flows: ['Launch pulse', 'Review anonymous feedback', 'Create action plan'],
    capabilities: [
      'Engagement and pulse surveys',
      'Anonymous feedback and recognition',
      'Wellbeing and workload-risk signals',
      'Department comparisons and recommended actions',
    ],
    records: [
      'Quarterly pulse • 84% response',
      'Engineering workload • Attention',
      'Recognition program • 426 recognitions',
    ],
  },
  'Workforce Planning': {
    summary: 'Model headcount, skills, capacity and cost before committing the organization to a plan.',
    stats: [
      ['Planned headcount', '1,320', 'Q4'],
      ['Open capacity', '72', '5.5%'],
      ['Plan variance', '$420K', 'Within range'],
    ],
    flows: ['Create scenario', 'Review demand plan', 'Submit workforce plan'],
    capabilities: [
      'Headcount and workforce-cost planning',
      'Demand, capacity and skill forecasting',
      'Scenario comparison and approval',
      'Position control and budget alignment',
    ],
    records: ['Q4 base plan • 1,320 people', 'Growth scenario • +72 roles', 'Efficiency scenario • $620K saved'],
  },
  Offboarding: {
    summary: 'Protect people and company data through a complete, respectful exit workflow.',
    stats: [
      ['Open exits', '9', '4 this week'],
      ['Tasks complete', '89%', '+4 pts'],
      ['Assets pending', '3', 'Needs action'],
    ],
    flows: ['Start offboarding', 'Schedule exit interview', 'Review final settlement'],
    capabilities: [
      'Resignation and notice-period tracking',
      'Knowledge transfer and equipment recovery',
      'Account deactivation and final settlement',
      'Exit interviews and attrition analysis',
    ],
    records: [
      'Jonas Lee • Last day Sep 06 • 72%',
      'Priya Shah • Last day Sep 12 • 88%',
      'Owen Taylor • Internal transfer • 94%',
    ],
  },
  'HR Operations': {
    summary: 'A single operational queue for requests, policies, documents, access and compliance.',
    stats: [
      ['Open requests', '126', '34 urgent'],
      ['SLA met', '92%', '+3 pts'],
      ['Audit exceptions', '4', 'Low risk'],
    ],
    flows: ['Open request inbox', 'Generate HR letter', 'Review access'],
    capabilities: [
      'HR service requests and SLA routing',
      'Policies, letters and document templates',
      'Permissions, consent and audit history',
      'Compliance, retention and integration controls',
    ],
    records: [
      'Employment letter • 18 requests',
      'Access change • 4 approvals',
      'Policy acknowledgement • 92% complete',
    ],
  },
  'Employee Relations': {
    summary: 'Manage sensitive workplace concerns consistently, privately and with a complete case history.',
    stats: [
      ['Open cases', '18', '4 high priority'],
      ['Within SLA', '94%', '+2 pts'],
      ['Mediation plans', '6', 'Active'],
    ],
    flows: ['Create confidential case', 'Review case queue', 'Schedule mediation'],
    capabilities: [
      'Confidential employee-relations case management',
      'Grievance, investigation and mediation workflows',
      'Restricted notes, evidence and outcome tracking',
      'Trend reporting with identity protection',
    ],
    records: [
      'Workplace concern • Confidential • In review',
      'Manager mediation • Scheduled',
      'Accommodation request • Action plan open',
    ],
  },
  'Policies & Compliance': {
    summary: 'Keep policies, acknowledgements, audits and regulatory obligations current across every region.',
    stats: [
      ['Policy coverage', '97%', '3 updates due'],
      ['Acknowledgements', '92%', '426 pending'],
      ['Audit actions', '14', '4 overdue'],
    ],
    flows: ['Publish policy update', 'Open compliance calendar', 'Review acknowledgements'],
    capabilities: [
      'Policy authoring, versions and approvals',
      'Employee acknowledgement campaigns',
      'Regional compliance obligations and evidence',
      'Retention, privacy and audit-control monitoring',
    ],
    records: [
      'Flexible work policy • 92% acknowledged',
      'India labour filing • Due Sep 12',
      'Privacy retention review • 4 actions',
    ],
  },
  'Organization Structure': {
    summary: 'Manage departments, teams, positions, reporting managers and the full organization hierarchy.',
    stats: [
      ['Departments', '12', '4 locations'],
      ['Teams', '46', 'All assigned'],
      ['Manager gaps', '3', 'Needs review'],
    ],
    flows: ['Open organization chart', 'Create department', 'Assign reporting manager'],
    capabilities: [
      'Department and team management',
      'Organization hierarchy and reporting lines',
      'Position and employee-status management',
      'Reporting manager structure and span of control',
    ],
    records: [
      'Product • 164 employees • 12 teams',
      'Engineering • 286 employees • 18 teams',
      'Operations • 218 employees • 9 teams',
    ],
  },
  Reports: {
    summary: 'Create trustworthy operational and strategic reports with privacy-aware access.',
    stats: [
      ['Saved reports', '48', '12 shared'],
      ['Scheduled exports', '16', 'All healthy'],
      ['Data freshness', '10 min', 'Current'],
    ],
    flows: ['Build custom report', 'Schedule export', 'Open audit log'],
    capabilities: [
      'Workforce and lifecycle reporting',
      'Compliance and audit reports',
      'Custom report builder, filters and scheduled delivery',
      'Aggregated privacy-aware executive views',
    ],
    records: [
      'Monthly workforce pack • Scheduled',
      'Payroll reconciliation • Finance only',
      'Attrition analysis • HR leadership',
    ],
  },
};

const employeeFeatures: Record<string, Feature> = {
  'My Profile': {
    summary: 'Review and maintain your personal, employment and skills information.',
    stats: [
      ['Profile complete', '94%', '2 items left'],
      ['Skills verified', '12', '3 new'],
      ['Documents', '18', 'All valid'],
    ],
    flows: ['Edit details', 'Add skill', 'Download profile'],
    capabilities: [
      'Personal and emergency details',
      'Job, manager and organization information',
      'Skills, experience and career interests',
      'Employment history and privacy controls',
    ],
    records: [
      'Contact details • Complete',
      'Skills profile • 3 awaiting verification',
      'Career interests • Updated last month',
    ],
  },
  Attendance: {
    summary: 'See your working time, attendance history and any exceptions.',
    stats: [
      ['Hours this week', '32h', 'On track'],
      ['Present days', '18', 'This month'],
      ['Exceptions', '0', 'All clear'],
    ],
    flows: ['Clock in', 'View timesheet', 'Report correction'],
    capabilities: [
      'Daily attendance and working hours',
      'Shift and schedule visibility',
      'Timesheets and correction requests',
      'Attendance history and exceptions',
    ],
    records: ['Today • 8h 06m • Complete', 'Yesterday • 7h 52m • Complete', 'Friday • Remote • Approved'],
  },
  Leave: {
    summary: 'Plan time away with clear balances, policies and approval status.',
    stats: [
      ['Annual leave', '14 days', 'Available'],
      ['Sick leave', '8 days', 'Available'],
      ['Pending', '1', 'Manager review'],
    ],
    flows: ['Request leave', 'View calendar', 'Read policy'],
    capabilities: [
      'Leave balances and policy rules',
      'Leave and work-from-home requests',
      'Team calendar and holiday list',
      'Approval history and cancellations',
    ],
    records: [
      'Aug 29–30 • Annual leave • Pending',
      'Jul 12 • Sick leave • Approved',
      'Jun 03 • Remote work • Approved',
    ],
  },
  Goals: {
    summary: 'Connect your goals to team priorities and keep progress visible.',
    stats: [
      ['Active goals', '4', '3 on track'],
      ['Progress', '72%', '+8 pts'],
      ['Due soon', '1', 'Sep 05'],
    ],
    flows: ['Update progress', 'Create goal', 'Request feedback'],
    capabilities: [
      'Personal and aligned team goals',
      'Progress, milestones and evidence',
      'Check-ins and manager comments',
      'Goal history and completion',
    ],
    records: ['Launch design system • 82%', 'Improve accessibility score • 70%', 'Mentor two designers • 64%'],
  },
  Performance: {
    summary: 'Prepare reviews, exchange feedback and turn conversations into development.',
    stats: [
      ['Review readiness', '4 of 5', 'On track'],
      ['Feedback received', '8', 'This cycle'],
      ['Check-in', 'Sep 02', 'Upcoming'],
    ],
    flows: ['Continue self-review', 'Request feedback', 'Open development plan'],
    capabilities: [
      'Self-review and manager review',
      'Peer feedback and recognition',
      'One-to-one conversation records',
      'Development goals and review history',
    ],
    records: ['Quarterly reflection • Draft', 'Manager check-in • Sep 02', 'Peer feedback • 2 new responses'],
  },
  Learning: {
    summary: 'Grow your skills through courses, learning paths and certifications.',
    stats: [
      ['Learning hours', '18h', '+3h'],
      ['Courses active', '3', '1 due soon'],
      ['Certificates', '6', 'All valid'],
    ],
    flows: ['Continue course', 'Browse catalogue', 'Add certificate'],
    capabilities: [
      'Personal learning paths',
      'Assigned and optional courses',
      'Certification records and expiry alerts',
      'Skill recommendations and career learning',
    ],
    records: [
      'Accessible product design • 74%',
      'Data privacy essentials • Complete',
      'Leadership foundations • Recommended',
    ],
  },
  'Pay & Benefits': {
    summary: 'Access your pay, tax and benefits information securely.',
    stats: [
      ['Latest net pay', '₹1,84,000', 'Aug payroll'],
      ['Benefits active', '6', 'All enrolled'],
      ['Documents', '12', 'Available'],
    ],
    flows: ['View payslip', 'Manage benefits', 'Open tax documents'],
    capabilities: [
      'Payslips and salary history',
      'Tax documents and declarations',
      'Benefits enrolment and coverage',
      'Compensation letters and privacy',
    ],
    records: ['August payslip • Available', 'Health coverage • Active', 'Tax declaration • Submitted'],
  },
  Documents: {
    summary: 'Keep employment letters, policies and personal HR documents together.',
    stats: [
      ['Documents', '18', 'All current'],
      ['Signatures due', '1', 'Sep 01'],
      ['Policy updates', '2', 'Unread'],
    ],
    flows: ['Upload document', 'Request letter', 'Review policies'],
    capabilities: [
      'Employment and compensation letters',
      'Personal document storage',
      'Policy acknowledgement',
      'Secure downloads and expiry reminders',
    ],
    records: ['Employment agreement • Signed', 'Remote work policy • Read', 'Benefits update • Signature due'],
  },
  Requests: {
    summary: 'Ask HR for help and follow every request through resolution.',
    stats: [
      ['Open requests', '2', 'Within SLA'],
      ['Resolved', '14', 'This year'],
      ['Average response', '6h', 'Healthy'],
    ],
    flows: ['Create request', 'Browse request types', 'Contact HR'],
    capabilities: [
      'HR help desk and case tracking',
      'Employment letter requests',
      'Payroll and benefits questions',
      'Confidential request routing',
    ],
    records: ['Benefits clarification • In progress', 'Employment letter • Ready', 'Payroll correction • Resolved'],
  },
};

const personalViewMap: Record<string, string> = {
  'My Profile': 'My Profile',
  'My Attendance': 'Attendance',
  'My Leave': 'Leave',
  'My Goals': 'Goals',
  'My Performance': 'Performance',
  'My Learning': 'Learning',
  'My Pay & Benefits': 'Pay & Benefits',
  'My Documents': 'Documents',
  'My Requests': 'Requests',
};

const sharedFeatures: Record<string, Feature> = {
  'My Team': {
    summary: 'Lead your direct team with clear availability, goals, growth conversations and decisions.',
    stats: [
      ['Direct reports', '8', '2 locations'],
      ['Goals on track', '81%', '+6 pts'],
      ['Approvals', '4', 'Need attention'],
    ],
    flows: ['Open team roster', 'Review approvals', 'Schedule team check-in'],
    capabilities: [
      'Team roster, availability and working status',
      'Goal progress and check-in preparation',
      'Leave, expense and position approvals',
      'Growth, mobility and succession conversations',
    ],
    records: [
      'Leadership team • 8 people • 2 away',
      'Quarterly goals • 81% on track',
      'Manager check-ins • 3 due this week',
    ],
  },
  Workload: {
    summary: 'Track team capacity, workload distribution and high-risk indicators with department comparisons.',
    stats: [
      ['Workload index', '71', '+2 pts'],
      ['High workload', '4 teams', 'Down 2'],
      ['Balanced teams', '82%', '+6 pts'],
    ],
    flows: ['Open workload dashboard', 'Compare departments', 'Create workload action'],
    capabilities: [
      'Low, moderate and high workload indicators',
      'Workload dashboard and period trends',
      'Department and team comparisons',
      'High-workload alerts and action tracking',
    ],
    records: ['Engineering • High • Action open', 'Product • Moderate • Improving', 'Operations • Low • Stable'],
  },
  'Audit Logs': {
    summary: 'Review a traceable history of access, configuration changes, approvals and sensitive workforce actions.',
    stats: [
      ['Events today', '284', 'All monitored'],
      ['Flagged events', '3', 'Review'],
      ['History', '12 months', 'Professional'],
    ],
    flows: ['Filter audit events', 'Review flagged access', 'Export audit history'],
    capabilities: [
      'User and role activity history',
      'Sensitive record access monitoring',
      'Configuration and approval audit trail',
      'Filterable exports with extended enterprise retention',
    ],
    records: [
      'Role scope updated • Maya Bennett • 10:42',
      'Payroll export • Finance approval • 09:18',
      'Employee record viewed • Authorized • 08:56',
    ],
  },
  Settings: {
    summary: 'Configure company preferences, organization design, permissions, policies and integration readiness.',
    stats: [
      ['Configuration', '94%', '2 items left'],
      ['Active roles', '6', 'Verified'],
      ['Connectors', '3', 'Ready'],
    ],
    flows: [
      'Edit company settings',
      'Manage role permissions',
      'Open integration center',
      'Request assisted onboarding',
    ],
    capabilities: [
      'Company profile and custom organization setup',
      'Role-based access and scope settings',
      'Leave, attendance and notification rules',
      'Enterprise integrations and data preferences',
      'Priority support and assisted platform onboarding',
    ],
    records: [
      'Fiscal year • April–March',
      'Default leave policy • India Standard',
      'Integration center • 3 connectors ready',
      'Assisted onboarding • Available on Enterprise',
    ],
  },
};

const executiveFeatures: Record<string, Feature> = {
  Workforce: {
    summary: 'Enterprise headcount, capacity and workforce health across regions and business units.',
    stats: [
      ['Headcount', '1,248', '+3.6%'],
      ['Capacity index', '74', '+3 pts'],
      ['Attrition', '11.8%', '-1.2 pts'],
    ],
    flows: ['Open workforce map', 'Compare regions', 'Review movement'],
    capabilities: [
      'Headcount, movement and span of control',
      'Workforce health and capacity',
      'Regional and business-unit comparison',
      'Aggregated demographics and representation',
    ],
    records: [
      'Engineering • 386 people • +6.2%',
      'Product • 234 people • +4.1%',
      'Customer Success • 186 people • -0.4%',
    ],
  },
  Departments: {
    summary: 'Compare departments and drill into the people within your permitted organizational scope.',
    stats: [
      ['Departments', '24', '6 regions'],
      ['On plan', '19', '79%'],
      ['Need attention', '5', 'Review'],
    ],
    flows: ['Compare departments', 'Open department roster', 'Review scorecard'],
    capabilities: [
      'Department scorecards and trends',
      'Headcount, goals and performance summaries',
      'Authorized employee detail access',
      'Department hiring, skills and workload',
    ],
    records: [
      'Engineering • Attention • Workload 69',
      'Product • Healthy • Performance 76',
      'Operations • Attention • Capacity 64',
    ],
  },
  Talent: {
    summary: 'Protect critical capability through succession, mobility and leadership-pipeline visibility.',
    stats: [
      ['Critical roles', '128', '84% covered'],
      ['Ready successors', '76', '+9'],
      ['Mobility matches', '426', 'This quarter'],
    ],
    flows: ['Open succession plan', 'Review critical talent', 'Explore mobility'],
    capabilities: [
      'Critical role and talent mapping',
      'Succession readiness and coverage',
      'Leadership pipeline and mobility',
      'Skills concentration and capability gaps',
    ],
    records: [
      'VP Engineering • 2 ready successors',
      'Regional GM APAC • Coverage gap',
      'Data leadership • 18 internal matches',
    ],
  },
  Performance: {
    summary: 'Organization performance, goal delivery and leadership effectiveness without review-level noise.',
    stats: [
      ['Performance index', '74', '+3 pts'],
      ['Goals on track', '68%', '+6 pts'],
      ['Review completion', '76%', '24 overdue'],
    ],
    flows: ['Open performance map', 'Review goal delivery', 'View calibration summary'],
    capabilities: [
      'Enterprise and department goal delivery',
      'Performance distribution and trends',
      'Leadership and manager effectiveness',
      'Aggregated calibration outcomes',
    ],
    records: [
      'Product • Index 76 • Improving',
      'Engineering • Index 72 • Stable',
      'Customer Success • Index 75 • Improving',
    ],
  },
  Compensation: {
    summary: 'Workforce cost, compensation distribution and budget alignment at the appropriate access level.',
    stats: [
      ['Workforce cost', '₹18.4Cr', '72% budget'],
      ['Pay growth', '4.2%', 'Within plan'],
      ['Equity gap', '2.8%', '-0.6 pts'],
    ],
    flows: ['Review cost plan', 'Compare departments', 'Open equity briefing'],
    capabilities: [
      'Total workforce and payroll trends',
      'Compensation distribution and pay equity',
      'Budget versus actual headcount cost',
      'Restricted individual detail by permission',
    ],
    records: ['Engineering • ₹5.4Cr • 73% plan', 'Product • ₹3.2Cr • 70% plan', 'Operations • ₹2.6Cr • 76% plan'],
  },
  Hiring: {
    summary: 'Strategic hiring demand, pipeline health, investment and delivery against the workforce plan.',
    stats: [
      ['Open roles', '38', '8 urgent'],
      ['Hiring plan', '71%', 'On track'],
      ['Cost per hire', '$6.8K', '-8%'],
    ],
    flows: ['Review hiring plan', 'Open priority roles', 'Compare sources'],
    capabilities: [
      'Hiring plan and requisition demand',
      'Pipeline health and forecast',
      'Time-to-hire and cost-to-hire',
      'Critical role and regional delivery',
    ],
    records: ['Engineering • 18 roles • 74% plan', 'Sales • 9 roles • 68% plan', 'Product • 6 roles • 82% plan'],
  },
  Experience: {
    summary: 'A privacy-aware view of engagement, wellbeing, belonging and the moments shaping employee experience.',
    stats: [
      ['Experience index', '71', '+2 pts'],
      ['Pulse response', '84%', '+7 pts'],
      ['Teams at risk', '3', 'Action plans open'],
    ],
    flows: ['Open experience map', 'Review action plans', 'Compare moments that matter'],
    capabilities: [
      'Engagement and employee-experience trends',
      'Wellbeing and sustainable-work signals',
      'Belonging and representation indicators',
      'Aggregated action-plan progress',
    ],
    records: [
      'Product experience • 78 • Improving',
      'Engineering workload • Attention',
      'Manager experience • 74 • Stable',
    ],
  },
  'Scenario Planning': {
    summary: 'Compare headcount, cost, skills and capacity choices before committing the organization to a plan.',
    stats: [
      ['Active scenarios', '4', '2 shared'],
      ['Base headcount', '1,320', 'Q4 plan'],
      ['Decision window', '12 days', 'Board review'],
    ],
    flows: ['Create scenario', 'Compare scenarios', 'Submit preferred plan'],
    capabilities: [
      'Headcount and workforce-cost modelling',
      'Hiring, attrition and capacity assumptions',
      'Side-by-side scenario comparison',
      'Approval notes and decision history',
    ],
    records: ['Base plan • 1,320 people • $24.7M', 'Growth plan • +72 roles • +$840K', 'Efficiency plan • $620K saved'],
  },
  'Risk & Forecasting': {
    summary: 'Forward-looking people, cost and capability signals connected to recommended executive action.',
    stats: [
      ['Overall risk', 'Medium', 'Improving'],
      ['Forecast accuracy', '91%', '+4 pts'],
      ['Critical alerts', '6', '2 new'],
    ],
    flows: ['Open risk register', 'Compare scenarios', 'Review recommendations'],
    capabilities: [
      'Attrition and critical-talent risk',
      'Workforce cost and capacity forecast',
      'Skills and leadership concentration',
      'Scenario modelling and action tracking',
    ],
    records: [
      'Engineering workload • High • Mitigation open',
      'APAC leadership coverage • Medium',
      'Q4 workforce cost • Low • Within range',
    ],
  },
  Reports: {
    summary: 'Board-ready workforce briefings with controlled drill-down and traceable definitions.',
    stats: [
      ['Briefings', '12', '4 scheduled'],
      ['Board metrics', '28', 'Current'],
      ['Freshness', '10 min', 'Live'],
    ],
    flows: ['Open board pack', 'Create briefing', 'Schedule delivery'],
    capabilities: [
      'Executive workforce scorecards',
      'Board and investor-ready summaries',
      'Department and regional drill-down',
      'Scheduled delivery and audit trail',
    ],
    records: ['Monthly workforce briefing • Ready', 'Q3 talent outlook • Draft', 'Workforce cost forecast • Scheduled'],
  },
};

function Brand() {
  return (
    <span className="brand">
      <i className="brand-mark" aria-hidden="true" />
      <b>
        Citi<span>Sphere</span>
      </b>
    </span>
  );
}

function featureFor(role: RoleName, view: string, persona = '') {
  if (personalViewMap[view]) return employeeFeatures[personalViewMap[view]];
  if (sharedFeatures[view]) return sharedFeatures[view];
  if (role === 'HR') return hrFeatures[view];
  if (role === 'Employee') return employeeFeatures[view];
  const base = executiveFeatures[view];
  if (persona === 'CFO' && base) {
    const finance: Record<string, Partial<Feature>> = {
      Workforce: {
        summary: 'Whole-organization workforce cost, headcount efficiency and plan variance for financial decisions.',
      },
      Compensation: {
        summary: 'Enterprise compensation spend, equity, market position and budget exposure for CFO approval.',
      },
      Hiring: {
        summary:
          'Hiring investment, vacancy cost and recruiting return against Northstar Labs’ approved financial plan.',
      },
      'Scenario Planning': {
        summary: 'Model headcount, compensation and hiring choices against revenue and operating-cost scenarios.',
      },
      Reports: { summary: 'Board-ready workforce financial packs with governed metrics and traceable assumptions.' },
    };
    return { ...base, ...finance[view] } as Feature;
  }
  if (persona === 'CTO' && base) {
    const technology: Record<string, Partial<Feature>> = {
      Workforce: {
        summary: 'Whole-organization technical capacity, engineering distribution and critical capability coverage.',
      },
      Talent: {
        summary: 'Technology succession, internal mobility and scarce-skill concentration across Northstar Labs.',
      },
      Hiring: { summary: 'Engineering and product hiring demand, pipeline health and priority technical roles.' },
      Performance: { summary: 'Aggregated technology delivery, goal momentum and leadership effectiveness.' },
      'Risk & Forecasting': {
        summary: 'Forward-looking platform capacity, skills concentration and technology workforce risks.',
      },
    };
    return { ...base, ...technology[view] } as Feature;
  }
  if (persona !== 'Department Head' || !base) return base;
  const scoped: Record<string, Partial<Feature>> = {
    Workforce: {
      summary: 'Engineering headcount, capacity and workforce health inside your permitted department.',
      stats: [
        ['Engineering people', '286', '+4.8%'],
        ['Capacity index', '71', 'Needs attention'],
        ['Attrition', '8.4%', '-0.8 pts'],
      ],
      flows: ['Open Engineering roster', 'Review team movement', 'Compare Engineering teams'],
      records: [
        'Engineering • 286 people • +4.8%',
        'Platform Engineering • 96 people • 73 capacity',
        'Quality Engineering • 54 people • 69 capacity',
      ],
    },
    Departments: {
      summary: 'Review Engineering teams and authorized employee details inside your department only.',
      stats: [
        ['Engineering teams', '6', '3 locations'],
        ['On plan', '5', '83%'],
        ['Need attention', '1', 'Review'],
      ],
      flows: ['Compare Engineering teams', 'Open Engineering roster', 'Review department scorecard'],
      records: [
        'Platform Engineering • Attention • Workload 74',
        'Product Engineering • Healthy • Performance 78',
        'Quality Engineering • Healthy • Capacity 81',
      ],
    },
    Talent: {
      summary: 'Protect Engineering capability through department succession, mobility and skills visibility.',
      stats: [
        ['Critical engineering roles', '18', '83% covered'],
        ['Ready successors', '9', '+2'],
        ['Internal matches', '26', 'This quarter'],
      ],
      flows: ['Open Engineering succession', 'Review critical engineering talent', 'Explore department mobility'],
      records: [
        'Platform Engineering lead • 2 ready successors',
        'Quality Engineering lead • Coverage gap',
        'Cloud architecture • 11 internal matches',
      ],
    },
    Performance: {
      summary: 'Engineering goal delivery and team performance, summarized without private review-level detail.',
      records: [
        'Engineering • Goal delivery 78%',
        'Platform Engineering • 6 reviews due',
        'Quality Engineering • Performance 81',
      ],
    },
    Compensation: {
      summary: 'Aggregated Engineering compensation, budget and equity signals within your authorized scope.',
      stats: [
        ['Engineering cost', '₹4.8Cr', '74% budget'],
        ['Pay position', '101%', 'To market'],
        ['Equity actions', '2', 'Department scope'],
      ],
      flows: ['Review Engineering compensation', 'Compare Engineering teams', 'Open department actions'],
      records: [
        'Engineering compensation • 74% budget',
        'Platform Engineering • 2 equity actions',
        'Engineering bonus pool • On plan',
      ],
    },
    Hiring: {
      summary: 'Engineering hiring demand and pipeline delivery against the approved department plan.',
      stats: [
        ['Engineering roles', '12', '4 urgent'],
        ['Hiring plan', '76%', 'On track'],
        ['Time to hire', '36 days', '-3 days'],
      ],
      flows: ['Review Engineering hiring plan', 'Open priority engineering roles', 'Compare engineering sources'],
      records: [
        'Engineering • 12 roles • 76% plan',
        'Cloud Engineering • 9 candidates',
        'Platform Engineering • 3 offers',
      ],
    },
    'Risk & Forecasting': {
      summary: 'Engineering workforce, capability and delivery risks connected to department action.',
      stats: [
        ['Department risk', 'Medium', 'Improving'],
        ['Forecast accuracy', '90%', '+3 pts'],
        ['Critical alerts', '2', '1 new'],
      ],
      flows: ['Open Engineering risk register', 'Compare department scenarios', 'Review department actions'],
      records: [
        'Platform Engineering workload • High • Mitigation open',
        'Cloud skills coverage • Medium',
        'Engineering Q4 cost • Low • Within range',
      ],
    },
    Reports: {
      summary: 'Engineering workforce briefings with controlled department drill-down and traceable definitions.',
      stats: [
        ['Department briefings', '6', '2 scheduled'],
        ['Department metrics', '18', 'Current'],
        ['Freshness', '10 min', 'Current'],
      ],
      flows: ['Open Engineering pack', 'Create department briefing', 'Schedule department delivery'],
      records: [
        'Engineering workforce briefing • Ready',
        'Engineering talent outlook • Draft',
        'Engineering cost forecast • Scheduled',
      ],
    },
  };
  return { ...base, ...scoped[view] } as Feature;
}

function searchItemsFor(role: RoleName, persona = '', lens: 'personal' | 'role' = 'role') {
  const groups =
    role === 'Employee'
      ? navGroups[role]
      : navGroups[role].filter((group, index) => (lens === 'personal' ? index === 0 : index > 0));
  const pages = groups.flatMap((group) => group.items);
  return pages.map((view) => {
    const feature = featureFor(role, view, persona);
    return { title: view, subtitle: feature?.summary || roleProfiles[role].subtitle, type: 'Page', target: view };
  });
}

function workflowFor(item: DrawerItem) {
  const text = `${item.title} ${item.view}`.toLowerCase();
  if (
    text.includes('payroll') ||
    text.includes('payslip') ||
    text.includes('finance sign-off') ||
    text.includes('variable pay')
  )
    return {
      label: 'Payroll control',
      summary: 'Review the current pay-run checks before routing this item to Finance or holding it for correction.',
      field: 'Payroll decision',
      options: ['Validated — ready for Finance', 'Return for correction', 'Place payroll item on hold'],
      primary: 'Save payroll decision',
      date: 'Effective pay date',
    };
  if (text.includes('leave') || text.includes('remote work') || text.includes('attendance exception'))
    return {
      label: 'Leave approval',
      summary: 'Review the request, available balance and policy eligibility before recording a decision.',
      field: 'Decision',
      options: ['Approve request', 'Request changes', 'Decline request'],
      primary: 'Record decision',
      date: 'Decision date',
    };
  if (
    text.includes('candidate') ||
    text.includes('interview') ||
    text.includes('requisition') ||
    item.view === 'Recruitment'
  )
    return {
      label: 'Hiring workflow',
      summary: 'Move the candidate or requisition to its next hiring stage and keep the recruiting team aligned.',
      field: 'Next stage',
      options: ['Screening', 'Interview', 'Offer', 'Hired', 'On hold'],
      primary: 'Update hiring stage',
      date: 'Next activity',
    };
  if (text.includes('onboarding') || text.includes('equipment') || text.includes('checklist'))
    return {
      label: 'Onboarding checklist',
      summary: 'Update the new hire checklist and flag anything that could delay a confident first day.',
      field: 'Checklist outcome',
      options: ['Task completed', 'Waiting on employee', 'Waiting on IT', 'Escalate blocker'],
      primary: 'Update checklist',
      date: 'Target completion',
    };
  if (text.includes('report') || text.includes('briefing') || text.includes('analytics') || text.includes('export'))
    return {
      label: 'Report setup',
      summary: 'Choose how this role-aware report should be prepared. Restricted fields remain excluded automatically.',
      field: 'Output',
      options: ['Open interactive report', 'Export PDF', 'Export CSV', 'Schedule delivery'],
      primary: 'Prepare report',
      date: 'Delivery date',
    };
  if (text.includes('course') || text.includes('learning') || text.includes('certificate') || text.includes('skill'))
    return {
      label: 'Learning progress',
      summary: 'Resume the selected learning item, record progress and keep the employee skill profile current.',
      field: 'Learning action',
      options: ['Resume from 74%', 'Mark current lesson complete', 'Add certificate', 'Save for later'],
      primary: 'Save learning progress',
      date: 'Target completion',
    };
  if (text.includes('goal') || text.includes('reflection') || text.includes('milestone'))
    return {
      label: 'Goal update',
      summary: 'Update progress against the selected outcome and capture context for the next manager conversation.',
      field: 'Progress update',
      options: ['On track', 'At risk', 'Blocked', 'Completed'],
      primary: 'Update goal',
      date: 'Next check-in',
    };
  if (
    text.includes('review') ||
    text.includes('feedback') ||
    text.includes('calibration') ||
    text.includes('performance')
  )
    return {
      label: 'Performance workflow',
      summary: 'Advance this review or feedback item with a clear next step and a private, auditable note.',
      field: 'Review step',
      options: ['Continue self-review', 'Request feedback', 'Submit for manager review', 'Complete review'],
      primary: 'Save review progress',
      date: 'Review date',
    };
  if (
    text.includes('attendance') ||
    text.includes('clock') ||
    text.includes('timesheet') ||
    text.includes('working status')
  )
    return {
      label: 'Time and attendance',
      summary: 'Record the correct work status or resolve an attendance item using the assigned schedule and policy.',
      field: 'Attendance action',
      options: ['Clock in now', 'Clock out now', 'Submit correction', 'Mark reviewed'],
      primary: 'Save attendance update',
      date: 'Work date',
    };
  if (text.includes('document') || text.includes('policy') || text.includes('signature') || text.includes('contract'))
    return {
      label: 'Document workflow',
      summary: 'Review, acknowledge or route this document while keeping access and version history intact.',
      field: 'Document action',
      options: ['Open document', 'Acknowledge policy', 'Request signature', 'Upload new version'],
      primary: 'Save document action',
      date: 'Due date',
    };
  if (text.includes('request') || text.includes('ask hr') || text.includes('support'))
    return {
      label: 'Employee request',
      summary: 'Create or progress a request with the right People Operations category and service expectation.',
      field: 'Request action',
      options: ['Create HR request', 'Add information', 'Escalate to specialist', 'Resolve request'],
      primary: 'Save request',
      date: 'Expected response',
    };
  if (text.includes('benefit') || text.includes('tax') || text.includes('pay'))
    return {
      label: 'Pay and benefits',
      summary:
        'Open or update this private pay and benefits task. Personal financial records remain visible only to the employee.',
      field: 'Personal action',
      options: ['Open latest payslip', 'Review benefits election', 'Update tax declaration', 'Request pay support'],
      primary: 'Continue securely',
      date: 'Effective date',
    };
  if (text.includes('scenario') || text.includes('forecast') || text.includes('workforce plan'))
    return {
      label: 'Planning scenario',
      summary: 'Compare the workforce impact of this scenario before saving it for leadership review.',
      field: 'Scenario decision',
      options: ['Model current plan', 'Compare growth scenario', 'Compare efficiency scenario', 'Submit for approval'],
      primary: 'Save scenario',
      date: 'Planning horizon',
    };
  if (text.includes('offboarding') || text.includes('exit'))
    return {
      label: 'Offboarding case',
      summary: 'Coordinate access, documents, equipment and knowledge transfer for a compliant employee exit.',
      field: 'Case action',
      options: ['Start offboarding', 'Complete handover task', 'Confirm access removal', 'Close case'],
      primary: 'Update offboarding case',
      date: 'Last working day',
    };
  if (text.includes('employee relation') || text.includes('confidential case'))
    return {
      label: 'Employee relations case',
      summary: 'Progress this restricted case using confidential notes and the assigned People partner.',
      field: 'Case status',
      options: ['Triage case', 'Begin investigation', 'Awaiting information', 'Resolve case'],
      primary: 'Save confidential update',
      date: 'Next review',
    };
  if (item.kind === 'record')
    return {
      label: 'Record details',
      summary: 'Review this role-permitted record and add a follow-up without changing unrelated workforce data.',
      field: 'Record action',
      options: ['Open full record', 'Add follow-up', 'Request correction', 'Mark reviewed'],
      primary: 'Save record action',
      date: 'Follow-up date',
    };
  return {
    label: item.kind === 'capability' ? 'Workspace tool' : 'Action workflow',
    summary: `Complete this ${item.view} task with a clear outcome and an auditable note.`,
    field: 'Outcome',
    options: ['Ready to proceed', 'In progress', 'Completed', 'Needs review'],
    primary: 'Save outcome',
    date: 'Due date',
  };
}

function ActionDrawer({
  item,
  owner,
  onClose,
  onSave,
  onReset,
}: {
  item: DrawerItem;
  owner: string;
  onClose: () => void;
  onSave: (status: string, note: string) => void;
  onReset: () => void;
}) {
  const workflow = workflowFor(item);
  const [status, setStatus] = useState(workflow.options[0]);
  const [note, setNote] = useState('');
  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="action-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header>
          <div>
            <p className="panel-kicker">
              {workflow.label} · {item.view}
            </p>
            <h2 id="drawer-title">{item.title}</h2>
          </div>
          <button aria-label="Close" onClick={onClose}>
            <X size={21} />
          </button>
        </header>
        <div className="drawer-summary">
          <span>
            <Sparkles size={20} />
          </span>
          <div>
            <b>Connected workflow</b>
            <p>{workflow.summary}</p>
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSave(status, note);
          }}
        >
          <label>
            {workflow.field}
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              {workflow.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <div className="drawer-field-row">
            <label>
              Responsible person
              <input value={owner} readOnly />
            </label>
            <label>
              {workflow.date}
              <PearlDateInput defaultValue="2026-09-05" ariaLabel={`Choose ${workflow.date.toLowerCase()}`} />
            </label>
          </div>
          <label>
            Decision note
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add context for the activity trail"
            />
          </label>
          <button className="button" type="submit">
            {workflow.primary}
          </button>
        </form>
        <footer>
          <span>Demo changes stay on this device and appear in recent activity.</span>
          <button type="button" onClick={onReset}>
            Reset this account
          </button>
        </footer>
      </aside>
    </div>
  );
}

function SearchDialog({
  role,
  persona,
  lens,
  query,
  setQuery,
  onClose,
  onChoose,
}: {
  role: RoleName;
  persona: string;
  lens: 'personal' | 'role';
  query: string;
  setQuery: (value: string) => void;
  onClose: () => void;
  onChoose: (item: { title: string; type: string; target: string }) => void;
}) {
  const items = useMemo(() => searchItemsFor(role, persona, lens), [role, persona, lens]);
  const [selected, setSelected] = useState(0);
  const normalized = query.trim().toLowerCase();
  const results = (
    normalized
      ? items.filter((item) => `${item.title} ${item.subtitle} ${item.type}`.toLowerCase().includes(normalized))
      : items
  ).slice(0, 12);
  function keys(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((index) => Math.min(index + 1, Math.max(0, results.length - 1)));
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((index) => Math.max(index - 1, 0));
    }
    if (event.key === 'Enter' && results[selected]) {
      event.preventDefault();
      onChoose(results[selected]);
    }
  }
  return (
    <div
      className="search-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="global-search" role="dialog" aria-modal="true" aria-label="Search CitiSphere">
        <header>
          <Search size={21} />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={keys}
            placeholder={`Search ${role === 'Employee' || lens === 'personal' ? 'My Space' : role === 'HR' ? 'People Operations' : 'Organization'}`}
          />
          <kbd>ESC</kbd>
          <button aria-label="Close search" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="search-meta">
          <span>{results.length} results</span>
          <span>{lens === 'personal' ? 'Personal access' : `Role-aware access · ${role}`}</span>
        </div>
        <div className="search-results">
          {results.length ? (
            results.map((item, index) => (
              <button
                key={`${item.type}-${item.title}-${index}`}
                className={selected === index ? 'selected' : ''}
                onMouseEnter={() => setSelected(index)}
                onClick={() => onChoose(item)}
              >
                <span className={item.type.toLowerCase()}>
                  {item.type === 'Page' ? (
                    <LayoutDashboard size={17} />
                  ) : item.type === 'Record' ? (
                    <Files size={17} />
                  ) : (
                    <Sparkles size={17} />
                  )}
                </span>
                <div>
                  <b>{item.title}</b>
                  <small>{item.subtitle}</small>
                </div>
                <em>{item.type}</em>
                <ChevronRight size={17} />
              </button>
            ))
          ) : (
            <div className="search-empty">
              <Search size={24} />
              <b>No matching results</b>
              <p>Try an employee, feature, document, request or report.</p>
            </div>
          )}
        </div>
        <footer>
          <span>
            <kbd>↑↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> open result
          </span>
          <span>
            <kbd>/</kbd> search anywhere
          </span>
        </footer>
      </section>
    </div>
  );
}

function workspaceToolCopy(item: string) {
  const value = item.toLowerCase();
  if (value.includes('directory') || value.includes('profile'))
    return 'Find governed employee records and review the information permitted by your role.';
  if (value.includes('attendance') || value.includes('time'))
    return 'Review working-time records, exceptions and the current operational status.';
  if (value.includes('leave') || value.includes('holiday'))
    return 'Manage balances, requests, policies and team availability in one workflow.';
  if (value.includes('payroll') || value.includes('compensation') || value.includes('benefit'))
    return 'Review private pay inputs, readiness checks and employee benefit records securely.';
  if (value.includes('recruit') || value.includes('candidate') || value.includes('hiring'))
    return 'Move approved roles and candidates through a consistent, accountable hiring process.';
  if (value.includes('onboard') || value.includes('lifecycle'))
    return 'Coordinate owners, tasks and due dates across important employee transitions.';
  if (value.includes('goal') || value.includes('performance') || value.includes('review'))
    return 'Connect goals, feedback and review progress without losing the employee context.';
  if (value.includes('learning') || value.includes('skill'))
    return 'Track development activity, capability progress and relevant learning records.';
  if (value.includes('report') || value.includes('analytic') || value.includes('insight'))
    return 'Open role-aware reporting with restricted fields removed automatically.';
  if (value.includes('document') || value.includes('policy') || value.includes('compliance'))
    return 'Maintain controlled documents, policy versions and acknowledgement history.';
  if (value.includes('asset') || value.includes('expense') || value.includes('request'))
    return 'Complete the operational request with clear ownership and an auditable outcome.';
  return 'Open this connected tool and continue the workflow within your assigned access scope.';
}

function intentRoute(role: RoleName, title: string, currentView: string) {
  const value = `${title} ${currentView}`.toLowerCase();
  if (value.includes('attendance') || value.includes('shift') || value.includes('working hour'))
    return role === 'Employee' ? 'Attendance' : 'Attendance & Leave';
  if (value.includes('leave') || value.includes('holiday') || value.includes('time away'))
    return role === 'Employee' ? 'Leave' : 'Attendance & Leave';
  if (value.includes('payroll') || value.includes('payslip') || value.includes('pay exception'))
    return role === 'Employee' ? 'Payroll' : 'Payroll & Compensation';
  if (value.includes('benefit') || value.includes('tax document'))
    return role === 'Employee' ? 'Payroll' : 'Payroll & Compensation';
  if (value.includes('candidate') || value.includes('recruit') || value.includes('interview'))
    return role === 'Executive' ? 'Hiring' : 'Recruitment';
  if (value.includes('hiring')) return role === 'Executive' ? 'Hiring' : 'Recruitment';
  if (value.includes('onboard')) return 'Onboarding';
  if (value.includes('offboard') || value.includes('exit')) return 'Offboarding';
  if (value.includes('employee') || value.includes('people directory') || value.includes('people record'))
    return 'People';
  if (value.includes('department') || value.includes('team structure') || value.includes('organization structure'))
    return role === 'Executive' ? 'Departments' : 'Organization Structure';
  if (value.includes('goal')) return role === 'Employee' ? 'Goals' : role === 'HR' ? 'Performance' : 'Talent';
  if (value.includes('performance') || value.includes('review') || value.includes('feedback'))
    return role === 'Executive' ? 'Talent' : 'Performance';
  if (value.includes('learning') || value.includes('skill') || value.includes('course'))
    return role === 'Executive' ? 'Talent' : 'Learning';
  if (value.includes('engagement') || value.includes('experience') || value.includes('pulse'))
    return role === 'Executive' ? 'Experience' : 'Engagement';
  if (value.includes('workload') || value.includes('capacity') || value.includes('coverage')) return 'Workload';
  if (value.includes('asset')) return role === 'Employee' ? 'My Assets' : 'Assets & Expenses';
  if (value.includes('expense')) return role === 'Employee' ? 'My Expenses' : 'Assets & Expenses';
  if (value.includes('request') || value.includes('employee relation'))
    return role === 'Employee' ? 'Requests' : 'Employee Relations';
  if (value.includes('document')) return role === 'Employee' ? 'Documents' : 'Policies & Compliance';
  if (value.includes('policy') || value.includes('compliance'))
    return role === 'Employee' ? 'Policies' : 'Policies & Compliance';
  if (value.includes('audit')) return 'Audit Logs';
  if (value.includes('invite') || value.includes('access') || value.includes('import'))
    return role === 'HR' ? 'Company Access' : currentView;
  if (value.includes('setting') || value.includes('configuration')) return 'Settings';
  if (value.includes('scenario') || value.includes('forecast') || value.includes('workforce plan'))
    return role === 'Executive' ? 'Scenario Planning' : 'Workforce Planning';
  if (value.includes('risk')) return 'Risk & Forecasting';
  if (
    value.includes('report') ||
    value.includes('analysis') ||
    value.includes('analytics') ||
    value.includes('briefing') ||
    value.includes('export')
  )
    return 'Reports';
  if (value.includes('workforce')) return 'Workforce';
  return currentView;
}

function NavigationHub({
  role,
  persona,
  view,
  open,
}: {
  role: RoleName;
  persona: string;
  view: string;
  open: (target: string) => void;
}) {
  const hub = hubFor(role, view);
  const [selected, setSelected] = useState(hub?.items[0] || '');
  if (!hub) return null;
  const feature = featureFor(role, selected, persona);
  const Icon = icons[selected] || Sparkles;
  return (
    <section className="page-surface navigation-hub">
      <div className="navigation-hub-intro">
        <div>
          <p className="panel-kicker">Connected workspace</p>
          <h2>{view}</h2>
          <p>{hub.summary}</p>
        </div>
      </div>
      <div className="navigation-tabs" role="tablist" aria-label={`${view} modules`}>
        {hub.items.map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={selected === item}
            className={selected === item ? 'active' : ''}
            onClick={() => setSelected(item)}
          >
            {item.replace(/^My /, '')}
          </button>
        ))}
      </div>
      {feature && (
        <div className="navigation-tab-panel" role="tabpanel">
          <header>
            <span>
              <Icon size={21} />
            </span>
            <div>
              <h3>{selected.replace(/^My /, '')}</h3>
              <p>{feature.summary}</p>
            </div>
            <div className="navigation-command-bar">
              <button className="primary" onClick={() => open(intentRoute(role, feature.flows[0], selected))}>
                {feature.flows[0]}
              </button>
              {feature.flows.slice(1, 3).map((flow) => (
                <button key={flow} onClick={() => open(intentRoute(role, flow, selected))}>
                  {flow}
                </button>
              ))}
              {feature.flows.length > 3 && (
                <details>
                  <summary>More</summary>
                  <div>
                    {feature.flows.slice(3).map((flow) => (
                      <button key={flow} onClick={() => open(intentRoute(role, flow, selected))}>
                        {flow}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              <button
                className="workspace-link"
                onClick={() => open(selected)}
                aria-label={`Open ${selected} workspace`}
              >
                <ArrowUpRight size={16} />
              </button>
            </div>
          </header>
          <section className="workspace-tools">
            <div className="workspace-tools-heading">
              <div>
                <p className="panel-kicker">Workspace tools</p>
                <h3>What you can do here</h3>
              </div>
              <span>{feature.capabilities.length} available</span>
            </div>
            <div>
              {feature.capabilities.map((item) => {
                const ToolIcon = icons[item] || CheckCircle2;
                return (
                  <button key={item} onClick={() => open(intentRoute(role, item, selected))}>
                    <span>
                      <ToolIcon size={18} />
                    </span>
                    <div>
                      <b>{item}</b>
                      <small>{workspaceToolCopy(item)}</small>
                    </div>
                    <em>Open</em>
                    <ChevronRight size={16} />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function ModulePage({
  role,
  persona,
  view,
  open,
  activity,
  preview,
}: {
  role: RoleName;
  persona?: string;
  view: string;
  open: (target: string) => void;
  activity: DemoEvent[];
  preview: boolean;
}) {
  const feature = featureFor(role, view, persona);
  if (!feature) return null;
  return (
    <section className="page-surface feature-page">
      {preview && (
        <div className="preview-module-notice" role="status">
          <ShieldAlert size={17} />
          <div>
            <b>Preview module</b>
            <span>
              This area uses clearly marked sample records until its production API is connected. Actions are saved only
              on this device.
            </span>
          </div>
        </div>
      )}
      <div className="page-title">
        <div>
          <p className="panel-kicker">{role} workspace</p>
          <h2>{view}</h2>
          <p>{feature.summary}</p>
        </div>
        <div className="page-command-bar">
          <button className="button small" onClick={() => open(intentRoute(role, feature.flows[0], view))}>
            {feature.flows[0]} <ArrowUpRight size={15} />
          </button>
          {feature.flows.slice(1, 3).map((flow) => (
            <button key={flow} onClick={() => open(intentRoute(role, flow, view))}>
              {flow}
            </button>
          ))}
        </div>
      </div>
      <div className="feature-stats">
        {feature.stats.map(([label, value, delta], index) => (
          <article key={label}>
            <span className={['blue', 'green', 'orange'][index]}>
              {index === 0 ? <Activity size={18} /> : index === 1 ? <CheckCircle2 size={18} /> : <Sparkles size={18} />}
            </span>
            <small>{label}</small>
            <strong>{value}</strong>
            <em>{delta}</em>
          </article>
        ))}
      </div>
      <div className="module-workbench">
        <section className="workspace-tools">
          <div className="workspace-tools-heading">
            <div>
              <p className="panel-kicker">Workspace tools</p>
              <h3>What you can do here</h3>
            </div>
            <span>{feature.capabilities.length} available</span>
          </div>
          <div>
            {feature.capabilities.map((item) => {
              const ToolIcon = icons[item] || CheckCircle2;
              return (
                <button key={item} onClick={() => open(intentRoute(role, item, view))}>
                  <span>
                    <ToolIcon size={18} />
                  </span>
                  <div>
                    <b>{item}</b>
                    <small>{workspaceToolCopy(item)}</small>
                  </div>
                  <em>Open</em>
                  <ChevronRight size={16} />
                </button>
              );
            })}
          </div>
        </section>
        <aside className="module-activity">
          <div>
            <p className="panel-kicker">Recent activity</p>
            <h3>Latest in {view}</h3>
          </div>
          {[
            ...activity.filter((event) => event.view === view).map((event) => `${event.title} • ${event.status}`),
            ...feature.records,
          ]
            .slice(0, 5)
            .map((record) => (
              <button key={record} onClick={() => open(intentRoute(role, record, view))}>
                <span>{record.split(' ')[0].slice(0, 2)}</span>
                <b>{record}</b>
                <ChevronRight size={15} />
              </button>
            ))}
        </aside>
      </div>
    </section>
  );
}

function PersonalSpace({
  role,
  profile,
  apiDashboard,
  open,
}: {
  role: RoleName;
  profile: Profile;
  apiDashboard: ApiDashboard | null;
  open: (view: string) => void;
}) {
  const routes = {
    profile: 'My Profile',
    attendance: role === 'Employee' ? 'Attendance' : 'My Attendance',
    leave: role === 'Employee' ? 'Leave' : 'My Leave',
    goals: role === 'Employee' ? 'Goals' : 'My Goals',
    performance: role === 'Employee' ? 'Performance' : 'My Performance',
    learning: role === 'Employee' ? 'Learning' : 'My Learning',
    pay: role === 'Employee' ? 'Pay & Benefits' : 'My Pay & Benefits',
    documents: role === 'Employee' ? 'Documents' : 'My Documents',
    requests: role === 'Employee' ? 'Requests' : 'My Requests',
  };
  const personal = apiDashboard?.personal;
  const responsibility = apiDashboard?.responsibility;
  const attendanceLabel =
    personal?.attendanceStatus === 'COMPLETE'
      ? 'Completed today'
      : personal?.attendanceStatus === 'CHECKED_IN'
        ? 'Checked in'
        : 'Not checked in';
  const worked = personal
    ? `${Math.floor(personal.workedMinutes / 60)}h ${personal.workedMinutes % 60}m today`
    : 'Open attendance';
  const agenda = personal
    ? [
        [
          personal.attendanceStatus === 'NOT_STARTED' ? 'Next' : 'Today',
          personal.attendanceStatus === 'NOT_STARTED' ? 'Check in for today' : attendanceLabel,
          'Attendance',
        ],
        [
          'Current',
          `${personal.pendingLeaveRequests} leave request${personal.pendingLeaveRequests === 1 ? '' : 's'} pending`,
          'Time away',
        ],
        [
          'Progress',
          `${personal.activeGoals} active goal${personal.activeGoals === 1 ? '' : 's'} · ${personal.goalProgress}% complete`,
          'Development',
        ],
      ]
    : [
        ['09:30', 'Design operations check-in', 'Team'],
        ['11:00', 'Quarterly goal review', 'Development'],
        ['14:30', 'Benefits enrollment reminder', 'Personal'],
      ];
  const roleArea =
    role === 'HR'
      ? {
          eyebrow: 'My people responsibilities',
          title: 'People Operations at a glance',
          copy: 'Move from your private employee record into the workforce areas you are responsible for.',
          route: 'People',
          action: 'Open HR Workspace',
          metrics: [
            ['People in scope', String(responsibility?.people ?? '—')],
            ['Requests awaiting review', String(responsibility?.pendingApprovals ?? '—')],
            ['Lifecycle cases', String(responsibility?.lifecycleTasks ?? '—')],
          ],
        }
      : role === 'Executive'
        ? {
            eyebrow: 'My leadership responsibilities',
            title: profile.position.includes('Engineering') ? 'My Department' : 'Executive office',
            copy: profile.position.includes('Engineering')
              ? 'Review Engineering people, capability and delivery signals within your permitted scope.'
              : 'Review organization-wide workforce decisions through your assigned executive perspective.',
            route: 'Overview',
            action: 'Open Executive Workspace',
            metrics: [
              ['People in scope', String(responsibility?.people ?? '—')],
              ['Departments', String(responsibility?.departments ?? '—')],
              ['Decisions due', String(responsibility?.pendingApprovals ?? '—')],
            ],
          }
        : null;
  return (
    <section className="personal-space">
      <div className="personal-welcome">
        <div>
          <p className="panel-kicker">Employee workspace · {profile.position}</p>
          <h2>Good morning, {profile.name.split(' ')[0]}</h2>
          <p>
            Your personal workday stays private and separate from your{' '}
            {role === 'Employee' ? 'employee' : role.toLowerCase()} responsibilities.
          </p>
        </div>
        <button className="button small" onClick={() => open(routes.profile)}>
          View my profile <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="my-day-grid">
        <button onClick={() => open(routes.attendance)}>
          <span className="green">
            <Clock3 size={20} />
          </span>
          <small>Working status</small>
          <b>{personal ? attendanceLabel : 'Open attendance'}</b>
          <em>{worked}</em>
        </button>
        <button onClick={() => open(routes.leave)}>
          <span className="orange">
            <Plane size={20} />
          </span>
          <small>Time away</small>
          <b>{personal ? `${personal.availableLeaveDays} leave days` : 'Open leave'}</b>
          <em>
            {personal
              ? `${personal.pendingLeaveRequests} request${personal.pendingLeaveRequests === 1 ? '' : 's'} pending`
              : 'Review balances'}
          </em>
        </button>
        <button onClick={() => open(routes.goals)}>
          <span className="blue">
            <Target size={20} />
          </span>
          <small>Goal momentum</small>
          <b>{personal ? `${personal.goalProgress}% complete` : 'Open goals'}</b>
          <em>
            {personal
              ? `${personal.activeGoals} active goal${personal.activeGoals === 1 ? '' : 's'}`
              : 'Review progress'}
          </em>
        </button>
        <button onClick={() => open(routes.pay)}>
          <span className="green">
            <WalletCards size={20} />
          </span>
          <small>Latest pay</small>
          <b>
            {personal?.latestPayDate
              ? new Date(personal.latestPayDate).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
              : 'No published payslip'}
          </b>
          <em>Private to you</em>
        </button>
      </div>
      <div className="personal-space-layout">
        <section className="app-panel my-agenda">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">My day</p>
              <h2>Today, at a glance</h2>
            </div>
            <CalendarDays size={20} />
          </div>
          {agenda.map(([time, title, type]) => (
            <button
              key={`${type}-${title}`}
              onClick={() =>
                open(
                  type === 'Attendance'
                    ? routes.attendance
                    : type === 'Time away'
                      ? routes.leave
                      : type === 'Development'
                        ? routes.goals
                        : 'My Space',
                )
              }
            >
              <span>{time}</span>
              <div>
                <b>{title}</b>
                <small>{type}</small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
        <aside className="app-panel personal-quick">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Quick access</p>
              <h2>Everything about me</h2>
            </div>
          </div>
          <div>
            {[
              [routes.performance, 'Reviews & feedback', Award],
              [routes.learning, 'Learning & skills', GraduationCap],
              [routes.documents, 'Documents', Files],
              [routes.requests, 'Ask HR', MessageSquare],
            ].map(([route, label, Icon]) => (
              <button key={String(route)} onClick={() => open(String(route))}>
                <span>
                  <Icon size={18} />
                </span>
                <b>{String(label)}</b>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </aside>
      </div>
      {roleArea && (
        <section className="role-area-bridge app-panel">
          <header>
            <div>
              <p className="panel-kicker">{roleArea.eyebrow}</p>
              <h2>{roleArea.title}</h2>
              <p>{roleArea.copy}</p>
            </div>
            <button className="button small" onClick={() => open(roleArea.route)}>
              {roleArea.action}
              <ArrowUpRight size={15} />
            </button>
          </header>
          <div>
            {roleArea.metrics.map(([label, value], index) => (
              <button key={label} onClick={() => open(roleArea.route)}>
                <span className={['blue', 'green', 'orange'][index]}>
                  {index === 0 ? <Users size={18} /> : index === 1 ? <Building2 size={18} /> : <Bell size={18} />}
                </span>
                <small>{label}</small>
                <b>{value}</b>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

const dashboardPanelLabels: Record<DashboardPanel, string> = {
  actions: 'Priority actions',
  metrics: 'Current snapshot',
  analytics: 'Decision intelligence',
  lifecycle: 'Employee lifecycle',
  lenses: 'Executive perspectives',
  modules: 'Workspace shortcuts',
};

function DashboardCustomizer({
  role,
  hidden,
  onToggle,
  onReset,
  onClose,
}: {
  role: RoleName;
  hidden: DashboardPanel[];
  onToggle: (panel: DashboardPanel) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const available = [
    'actions',
    'metrics',
    'analytics',
    role === 'HR' ? 'lifecycle' : role === 'Executive' ? 'lenses' : null,
    'modules',
  ].filter(Boolean) as DashboardPanel[];
  return (
    <div
      className="customize-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="dashboard-customizer" role="dialog" aria-modal="true" aria-labelledby="customize-title">
        <header>
          <div>
            <p className="panel-kicker">Personalize this view</p>
            <h2 id="customize-title">Customize dashboard</h2>
            <p>Choose which sections appear. This preference stays on this device.</p>
          </div>
          <button aria-label="Close customization" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div>
          {available.map((panel) => (
            <label key={panel}>
              <span>
                <b>{dashboardPanelLabels[panel]}</b>
                <small>{hidden.includes(panel) ? 'Hidden from dashboard' : 'Visible on dashboard'}</small>
              </span>
              <input type="checkbox" checked={!hidden.includes(panel)} onChange={() => onToggle(panel)} />
              <i />
            </label>
          ))}
        </div>
        <footer>
          <button onClick={onReset}>Restore defaults</button>
          <button className="button small" onClick={onClose}>
            Done
          </button>
        </footer>
      </aside>
    </div>
  );
}

function Overview({
  role,
  persona,
  profile,
  apiDashboard,
  act,
  open,
  hidden,
}: {
  role: RoleName;
  persona: string;
  profile: Profile;
  apiDashboard: ApiDashboard | null;
  act: (title: string, kind: 'action' | 'capability' | 'record', view?: string) => void;
  open: (view: string) => void;
  hidden: DashboardPanel[];
}) {
  const [demoRevision, setDemoRevision] = useState(0);
  useEffect(() => {
    function sync() {
      setDemoRevision((value) => value + 1);
    }
    window.addEventListener('citisphere-demo-change', sync);
    return () => window.removeEventListener('citisphere-demo-change', sync);
  }, []);
  const live = useMemo(() => {
    if (apiDashboard?.metrics) {
      const m = apiDashboard.metrics;
      const actions = apiDashboard.actions?.length ? apiDashboard.actions : profile.actions;
      if (role === 'Employee')
        return {
          metrics: [
            ['Goal progress', `${Math.round(Number(m.goalProgress ?? 0))}%`, `${m.activeGoals ?? 0} active goals`],
            ['Leave balance', `${m.availableLeave ?? 0} days`, `${m.pendingRequests ?? 0} pending`],
            ['Learning', `${Math.round(Number(m.learningProgress ?? 0))}%`, 'Course progress'],
            ['Attendance', String(m.attendanceStatus ?? 'Not started').replaceAll('_', ' '), 'Today'],
          ] as Profile['metrics'],
          actions,
          joining: 0,
          pendingLeave: Number(m.pendingRequests ?? 0),
        };
      if (role === 'HR')
        return {
          metrics: [
            ['Active workforce', String(m.activeEmployees ?? 0), 'Live database'],
            ['Open positions', String(m.openRequisitions ?? 0), 'Current'],
            ['Pending leave', String(m.pendingLeave ?? 0), 'Needs review'],
            ['Onboarding', String(m.onboarding ?? 0), 'Open tasks'],
          ] as Profile['metrics'],
          actions,
          joining: Number(m.onboarding ?? 0),
          pendingLeave: Number(m.pendingLeave ?? 0),
        };
      if (role === 'Executive')
        return {
          metrics: [
            ['Headcount', String(m.headcount ?? 0), 'Live database'],
            ['Open roles', String(m.openRoles ?? 0), 'Hiring plan'],
            ['Pending decisions', String(m.pendingApprovals ?? 0), 'Needs review'],
            ['Lifecycle tasks', String(m.lifecycleTasks ?? 0), 'Current scope'],
          ] as Profile['metrics'],
          actions,
          joining: 0,
          pendingLeave: Number(m.pendingApprovals ?? 0),
        };
    }
    if (demoRevision < 0 || role !== 'HR' || typeof window === 'undefined')
      return { metrics: profile.metrics, actions: profile.actions, joining: 12, pendingLeave: 3 };
    try {
      const payroll = JSON.parse(window.localStorage.getItem('citisphere-connected-payroll') || 'null') || [
        { done: true },
        { done: true },
        { done: false },
        { done: false },
        { done: false },
      ];
      const leave = JSON.parse(window.localStorage.getItem('citisphere-connected-leave') || 'null') || [
        { status: 'Pending' },
        { status: 'Pending' },
        { status: 'Pending' },
      ];
      const onboarding =
        JSON.parse(window.localStorage.getItem('citisphere-connected-onboarding') || 'null') ||
        Array.from({ length: 4 });
      const readiness = 92 + payroll.filter((item: { done: boolean }) => item.done).length * 2;
      const pendingLeave = leave.filter((item: { status: string }) => item.status === 'Pending').length;
      return {
        metrics: [
          profile.metrics[0],
          profile.metrics[1],
          ['Payroll readiness', `${readiness}%`, readiness === 100 ? 'Ready for Finance' : 'On track'],
          profile.metrics[3],
        ] as Profile['metrics'],
        actions: [
          `${pendingLeave} leave requests need review`,
          profile.actions[0],
          readiness === 100 ? 'Payroll is ready for Finance' : 'Payroll inputs close tomorrow',
        ],
        joining: 8 + onboarding.length,
        pendingLeave,
      };
    } catch {
      return { metrics: profile.metrics, actions: profile.actions, joining: 12, pendingLeave: 3 };
    }
  }, [role, profile, demoRevision, apiDashboard]);
  const responsibility = apiDashboard?.responsibility;
  const attendanceRate = responsibility?.people
    ? Math.round((responsibility.attendanceRecordedToday / responsibility.people) * 100)
    : 0;
  const absentToday = responsibility
    ? Math.max(0, responsibility.people - responsibility.attendanceRecordedToday - responsibility.onLeaveToday)
    : 0;
  const hiringStages = responsibility
    ? [responsibility.applications, responsibility.screening, responsibility.interviews, responsibility.offers]
    : [0, 0, 0, 0];
  const hiringMaximum = Math.max(1, ...hiringStages);
  return (
    <>
      {!hidden.includes('actions') && (
        <section className="action-strip app-panel">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Needs your attention</p>
              <h2>
                Priority actions <span>{live.actions.length}</span>
              </h2>
            </div>
            <button onClick={() => act('Priority action center', 'capability')}>
              View all <ChevronRight size={15} />
            </button>
          </div>
          <div>
            {live.actions.map((action, index) => (
              <button key={action} onClick={() => act(action, 'action')}>
                <span className={index === 1 ? 'green' : 'orange'}>
                  {index === 0 ? (
                    <ShieldAlert size={20} />
                  ) : index === 1 ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <Clock3 size={20} />
                  )}
                </span>
                <div>
                  <b>{action}</b>
                  <small>{['Due today', 'Updated 1 hour ago', 'Due this week'][index]}</small>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </section>
      )}
      {!hidden.includes('metrics') && (
        <section className="metric-board app-panel">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Current position</p>
              <h2>
                {role === 'Employee'
                  ? 'My snapshot'
                  : role === 'HR'
                    ? 'People operations snapshot'
                    : persona === 'Department Head'
                      ? 'Engineering workforce snapshot'
                      : 'Enterprise workforce snapshot'}
              </h2>
            </div>
          </div>
          <div>
            {live.metrics.map(([label, value, delta], index) => (
              <button key={label} onClick={() => act(`${label} details`, 'record')}>
                <small>{label}</small>
                <strong>{value}</strong>
                <em className={delta.startsWith('-') ? 'orange' : ''}>{delta}</em>
                <span className={index === 2 ? 'orange' : index === 3 ? 'blue' : 'green'}>
                  <Activity size={19} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {role === 'Executive' && !hidden.includes('analytics') && (
        <section className="decision-analytics decision-story app-panel">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Decision intelligence</p>
              <h2>One signal. One clear decision.</h2>
            </div>
            <span className="decision-freshness">Updated from connected records</span>
          </div>
          <div className="decision-story-layout">
            <article className="decision-signal">
              <span>
                <Activity size={20} />
              </span>
              <p className="panel-kicker">Signal</p>
              <h3>
                {responsibility?.openRoles
                  ? `${responsibility.openRoles} open roles need workforce attention`
                  : 'No open-role pressure detected'}
              </h3>
              <p>
                {responsibility?.openRoles
                  ? 'Compare current hiring demand with available people and lifecycle workload before committing the next plan.'
                  : 'The connected workforce records do not currently show unresolved hiring demand.'}
              </p>
              <div>
                <small>Impact</small>
                <b>
                  {responsibility?.pendingApprovals
                    ? `${responsibility.pendingApprovals} people decisions are still awaiting review.`
                    : 'No pending leave decisions in your scope.'}
                </b>
              </div>
            </article>
            <article className="decision-trend">
              <header>
                <div>
                  <small>Current workforce snapshot</small>
                  <b>Live scoped records</b>
                </div>
                <em>{responsibility?.people ?? 0} people in scope</em>
              </header>
              <div aria-label="Current workforce snapshot">
                {[
                  ['People', responsibility?.people ?? 0],
                  ['Roles', responsibility?.openRoles ?? 0],
                  ['Approvals', responsibility?.pendingApprovals ?? 0],
                  ['Tasks', responsibility?.lifecycleTasks ?? 0],
                ].map(([label, value], index, array) => {
                  const max = Math.max(1, ...array.map((entry) => Number(entry[1])));
                  return (
                    <i
                      key={String(label)}
                      className={index === 0 ? 'active' : ''}
                      style={{ height: `${Math.max(8, (Number(value) / max) * 100)}%` }}
                    >
                      <span>{label}</span>
                    </i>
                  );
                })}
              </div>
              <footer>
                <span>Source: workforce, hiring and lifecycle records</span>
                <button onClick={() => open('Reports')}>
                  View analysis <ArrowUpRight size={14} />
                </button>
              </footer>
            </article>
            <aside className="decision-queue">
              <p className="panel-kicker">Recommended decisions</p>
              <button onClick={() => open('Planning')}>
                <span>01</span>
                <div>
                  <b>Review capacity plan</b>
                  <small>Compare demand with available workforce</small>
                </div>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => open('Talent')}>
                <span>02</span>
                <div>
                  <b>Prioritise critical roles</b>
                  <small>Focus hiring effort on delivery constraints</small>
                </div>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => open('Workforce')}>
                <span>03</span>
                <div>
                  <b>Check team coverage</b>
                  <small>Review current workload and availability</small>
                </div>
                <ChevronRight size={16} />
              </button>
            </aside>
          </div>
          <footer className="decision-scope">
            <span>Scope: {profile.scope}</span>
            <span>Explanation uses aggregated workforce data</span>
          </footer>
        </section>
      )}
      {role === 'HR' && !hidden.includes('lifecycle') && (
        <section className="lifecycle-panel app-panel">
          <div className="app-heading">
            <div>
              <p className="panel-kicker">Employee lifecycle</p>
              <h2>From candidate to alumni</h2>
            </div>
            <button onClick={() => open('People')}>
              Open people records <ChevronRight size={15} />
            </button>
          </div>
          <div>
            {(responsibility
              ? [
                  ['Recruitment', `${responsibility.openRoles} open roles`, 'blue'],
                  ['Onboarding', `${responsibility.onboardingPlans} active plans`, 'green'],
                  ['Active workforce', `${responsibility.people} people`, 'green'],
                  ['Growth', `${responsibility.openReviews} open reviews`, 'orange'],
                  ['Offboarding', `${responsibility.offboardingPlans} active plans`, 'orange'],
                ]
              : [
                  ['Recruitment', '38 roles', 'blue'],
                  ['Onboarding', `${live.joining} joining`, 'green'],
                  ['Active workforce', '1,248 people', 'green'],
                  ['Growth', '76% reviews', 'orange'],
                  ['Offboarding', '9 exits', 'orange'],
                ]
            ).map(([name, value, tone]) => (
              <button
                key={name}
                onClick={() => open(name === 'Active workforce' ? 'People' : name === 'Growth' ? 'Performance' : name)}
              >
                <span className={tone} />
                <b>{name}</b>
                <small>{value}</small>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      {role === 'HR' && (
        <section className="hr-overview-operations">
          <article className="app-panel attendance-overview">
            <div className="app-heading">
              <div>
                <p className="panel-kicker">Time and availability</p>
                <h2>Attendance & leave</h2>
              </div>
              <button onClick={() => open('Attendance & Leave')}>
                View report <ChevronRight size={15} />
              </button>
            </div>
            <div className="attendance-overview-body">
              <div>
                <strong>{attendanceRate}%</strong>
                <span>Attendance recorded today</span>
                <em>Current scoped workforce</em>
              </div>
              <div className="attendance-mini-chart" aria-label="Today's attendance distribution">
                {[
                  [responsibility?.attendanceRecordedToday ?? 0, 'Present'],
                  [responsibility?.onLeaveToday ?? 0, 'Leave'],
                  [absentToday, 'No record'],
                ].map(([value, label]) => (
                  <i
                    key={String(label)}
                    style={{
                      height: `${Math.max(8, (Number(value) / Math.max(1, responsibility?.people ?? 1)) * 100)}%`,
                    }}
                  >
                    <span>{label}</span>
                  </i>
                ))}
              </div>
              <ul>
                <li>
                  <i className="blue" />
                  Recorded <b>{responsibility?.attendanceRecordedToday ?? 0}</b>
                </li>
                <li>
                  <i className="green" />
                  On leave <b>{responsibility?.onLeaveToday ?? 0}</b>
                </li>
                <li>
                  <i className="orange" />
                  No record <b>{absentToday}</b>
                </li>
              </ul>
            </div>
          </article>
          <article className="app-panel recruitment-overview">
            <div className="app-heading">
              <div>
                <p className="panel-kicker">Hiring delivery</p>
                <h2>Recruitment & onboarding</h2>
              </div>
              <button onClick={() => open('Talent')}>
                View all <ChevronRight size={15} />
              </button>
            </div>
            <div className="pipeline-summary">
              {[
                ['Applications', hiringStages[0]],
                ['Screening', hiringStages[1]],
                ['Interviews', hiringStages[2]],
                ['Offers', hiringStages[3]],
              ].map(([label, value]) => (
                <span key={String(label)}>
                  <b>{value}</b>
                  {label}
                </span>
              ))}
            </div>
            <div className="pipeline-track live">
              {hiringStages.map((value, index) => (
                <i key={index} style={{ opacity: 0.2 + (0.8 * Number(value)) / hiringMaximum }} />
              ))}
            </div>
            <div className="onboarding-summary live-summary-card">
              <header>
                <b>Lifecycle workload</b>
                <small>Connected plans and tasks</small>
              </header>
              <button onClick={() => open('Onboarding')}>
                <span>ON</span>
                <div>
                  <b>{responsibility?.onboardingPlans ?? 0} active onboarding plans</b>
                  <small>Open the workflow for employee-level progress</small>
                </div>
                <strong>{responsibility?.lifecycleTasks ?? 0} tasks</strong>
              </button>
              <button onClick={() => open('Offboarding')}>
                <span>OF</span>
                <div>
                  <b>{responsibility?.offboardingPlans ?? 0} active offboarding plans</b>
                  <small>Review exits, ownership and due dates</small>
                </div>
                <strong>Open</strong>
              </button>
            </div>
          </article>
        </section>
      )}
      {role === 'Executive' && (
        <section className="executive-briefing">
          <article className="app-panel">
            <div className="app-heading">
              <div>
                <p className="panel-kicker">Department health</p>
                <h2>Workforce comparison</h2>
              </div>
              <button onClick={() => open('Workforce')}>
                View workforce <ChevronRight size={15} />
              </button>
            </div>
            <div className="executive-list">
              <button onClick={() => open('Workforce')}>
                <span>Engineering</span>
                <b>74</b>
                <em>Stable</em>
              </button>
              <button onClick={() => open('Workforce')}>
                <span>Product</span>
                <b>81</b>
                <em>Healthy</em>
              </button>
              <button onClick={() => open('Workforce')}>
                <span>Operations</span>
                <b>68</b>
                <em className="attention">Attention</em>
              </button>
            </div>
          </article>
          <article className="app-panel">
            <div className="app-heading">
              <div>
                <p className="panel-kicker">Leadership focus</p>
                <h2>Risks and decisions</h2>
              </div>
              <button onClick={() => open('Planning')}>
                Open planning <ChevronRight size={15} />
              </button>
            </div>
            <div className="executive-decisions">
              <button onClick={() => open('Planning')}>
                <ShieldAlert size={18} />
                <span>
                  <b>Engineering workload</b>
                  <small>Mitigation plan needs review</small>
                </span>
                <em>High</em>
              </button>
              <button onClick={() => open('Talent')}>
                <Users size={18} />
                <span>
                  <b>Succession coverage</b>
                  <small>Two critical roles need successors</small>
                </span>
                <em>Medium</em>
              </button>
              <button onClick={() => open('Planning')}>
                <BadgeDollarSign size={18} />
                <span>
                  <b>Workforce plan</b>
                  <small>Quarterly scenario awaiting decision</small>
                </span>
                <em>Due</em>
              </button>
            </div>
          </article>
        </section>
      )}
    </>
  );
}

function SupportPage({
  view,
  role,
  persona,
  act,
  read,
  onRead,
  onMarkAll,
}: {
  view: string;
  role: RoleName;
  persona: string;
  act: (title: string, kind: 'action' | 'capability' | 'record', view?: string) => void;
  read: number[];
  onRead: (id: number) => void;
  onMarkAll: () => void;
}) {
  const [filter, setFilter] = useState('All');
  const [helpQuery, setHelpQuery] = useState('');
  const [selectedGuide, setSelectedGuide] = useState('Getting started');
  const [supportOpen, setSupportOpen] = useState(false);
  const guides = [
    {
      title: 'Getting started',
      copy: 'Learn your workspace in five minutes.',
      steps: [
        'Choose the workspace module you need from the left navigation.',
        'Use global search or press / to find pages and permitted records.',
        'Complete a workflow and review the saved change in recent activity.',
      ],
    },
    {
      title: 'Roles and scope',
      copy: 'Understand permission-aware access.',
      steps: [
        'Employees can access only their own profile and self-service records.',
        'HR can operate the full employee lifecycle for the organization.',
        'Executives receive aggregated insight; department heads stay inside their assigned department.',
      ],
    },
    {
      title: 'HRM workflows',
      copy: 'Run employee lifecycle processes.',
      steps: [
        'Recruit candidates and move accepted hires into onboarding.',
        'Review attendance, leave and payroll controls from their operational queues.',
        'Use performance, learning, engagement and offboarding workspaces for the remaining lifecycle.',
      ],
    },
    {
      title: 'Privacy and analytics',
      copy: 'Understand responsible workforce insight.',
      steps: [
        'Sensitive pay and wellbeing information stays restricted by role.',
        'Executive analytics use aggregated signals instead of private review detail.',
        'Saved demo actions remain on this device and can be reset from a workflow panel.',
      ],
    },
    {
      title: 'Payroll and compensation',
      copy: 'Validate inputs, exceptions and approvals.',
      steps: [
        'Open Payroll & Compensation and review the readiness controls.',
        'Resolve employee changes, attendance inputs and variable-pay approvals in order.',
        'Prepare the reconciliation report before routing the run to Finance.',
      ],
    },
    {
      title: 'Reports and exports',
      copy: 'Prepare role-aware reports and sample files.',
      steps: [
        'Open Reports or choose an export action from a connected module.',
        'Select the permitted fields, output type and delivery date.',
        'Save the workflow to add an auditable entry to recent activity.',
      ],
    },
    {
      title: 'Employee self-service',
      copy: 'Manage profile, leave, pay and requests.',
      steps: [
        'Use My Profile to review employment details and privacy preferences.',
        'Use Leave to check balances, policy guidance and request status.',
        'Use Pay & Benefits for private payslips, benefits and tax documents.',
      ],
    },
    {
      title: 'Troubleshooting',
      copy: 'Resolve common workspace issues quickly.',
      steps: [
        'Use Refresh in the workspace header to reload the current view.',
        'If sample changes become confusing, reset the current demo account.',
        'Contact support with the page, task and expected result if the issue continues.',
      ],
    },
  ];
  const standard = [
    {
      id: 0,
      title: 'Payroll inputs close tomorrow',
      copy: '24 exceptions and 18 variable-pay approvals remain.',
      time: '10 minutes ago',
      tone: 'orange',
      category: 'Payroll',
    },
    {
      id: 1,
      title: 'Your workforce briefing is ready',
      copy: 'The August briefing includes six updated signals.',
      time: '35 minutes ago',
      tone: 'blue',
      category: 'People',
    },
    {
      id: 2,
      title: 'Three requests need approval',
      copy: 'Leave, equipment and position-control decisions are waiting.',
      time: 'Today',
      tone: 'green',
      category: 'Approvals',
    },
    {
      id: 3,
      title: 'A new policy requires acknowledgement',
      copy: 'Review the updated flexible-work and privacy policy.',
      time: 'Yesterday',
      tone: 'blue',
      category: 'System',
    },
  ];
  const departmentHead = [
    {
      id: 0,
      title: 'Engineering workload action is due',
      copy: 'Two Engineering teams remain above the healthy workload threshold.',
      time: '10 minutes ago',
      tone: 'orange',
      category: 'People',
    },
    {
      id: 1,
      title: 'Your Engineering briefing is ready',
      copy: 'The August department pack includes six updated workforce signals.',
      time: '35 minutes ago',
      tone: 'blue',
      category: 'People',
    },
    {
      id: 2,
      title: 'Six Engineering roles need approval',
      copy: 'Approved department positions are ready for your decision.',
      time: 'Today',
      tone: 'green',
      category: 'Approvals',
    },
    {
      id: 3,
      title: 'A new policy requires acknowledgement',
      copy: 'Review the updated flexible-work and privacy policy.',
      time: 'Yesterday',
      tone: 'blue',
      category: 'System',
    },
  ];
  const employee = [
    {
      id: 0,
      title: 'Your leave request is pending',
      copy: 'Noah Williams will review your August leave request.',
      time: '10 minutes ago',
      tone: 'orange',
      category: 'Approvals',
    },
    {
      id: 1,
      title: 'New learning recommendation',
      copy: 'Accessibility leadership was added to your learning plan.',
      time: '35 minutes ago',
      tone: 'blue',
      category: 'People',
    },
    {
      id: 2,
      title: 'August payslip is available',
      copy: 'Your latest private pay document is ready.',
      time: 'Today',
      tone: 'green',
      category: 'Payroll',
    },
    {
      id: 3,
      title: 'A new policy requires acknowledgement',
      copy: 'Review the updated flexible-work and privacy policy.',
      time: 'Yesterday',
      tone: 'blue',
      category: 'System',
    },
  ];
  const notifications =
    role === 'Employee' ? employee : role === 'Executive' && persona === 'Department Head' ? departmentHead : standard;
  const visible = filter === 'All' ? notifications : notifications.filter((item) => item.category === filter);
  if (view === 'Notifications')
    return (
      <section className="page-surface narrow-page notification-center">
        <div className="page-title">
          <div>
            <p className="panel-kicker">Activity center</p>
            <h2>Updates that need you</h2>
            <p>Important workflow activity across your permitted workspace.</p>
          </div>
          <button disabled={read.length === notifications.length} onClick={onMarkAll}>
            Mark all as read
          </button>
        </div>
        <div className="notification-filters" aria-label="Notification categories">
          {['All', 'Approvals', 'Payroll', 'People', 'System'].map((category) => (
            <button
              key={category}
              className={filter === category ? 'active' : ''}
              aria-pressed={filter === category}
              onClick={() => setFilter(category)}
            >
              {category}
            </button>
          ))}
        </div>
        <div className="notification-list">
          {visible.length ? (
            visible.map((item) => (
              <button
                key={item.id}
                className={!read.includes(item.id) ? 'unread' : ''}
                onClick={() => {
                  onRead(item.id);
                  act(item.title, 'record', view);
                }}
              >
                <span className={item.tone}>
                  <Bell size={18} />
                </span>
                <div>
                  <b>{item.title}</b>
                  <p>{item.copy}</p>
                  <small>{item.time}</small>
                </div>
                {!read.includes(item.id) && <i aria-label="Unread" />}
                <ChevronRight size={16} />
              </button>
            ))
          ) : (
            <div className="notification-empty">
              <CheckCircle2 size={22} />
              <b>No {filter.toLowerCase()} notifications</b>
              <span>You are clear in this category.</span>
            </div>
          )}
        </div>
      </section>
    );
  const filteredGuides = guides.filter((guide) =>
    `${guide.title} ${guide.copy} ${guide.steps.join(' ')}`.toLowerCase().includes(helpQuery.trim().toLowerCase()),
  );
  const guide = guides.find((item) => item.title === selectedGuide) || guides[0];
  return (
    <section className="page-surface narrow-page help-center">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Help center</p>
          <h2>How can we help?</h2>
          <p>Search practical guidance, follow a walkthrough or contact the CitiSphere support team.</p>
        </div>
        <button
          className="button small"
          onClick={() => setSupportOpen(true)}
        >
          Contact support
        </button>
      </div>
      <div className="help-hero">
        <Search size={18} />
        <input
          aria-label="Search help"
          value={helpQuery}
          onChange={(event) => setHelpQuery(event.target.value)}
          placeholder="Search guides, features and common questions"
        />
      </div>
      {filteredGuides.length ? (
        <div className="help-layout">
          <div className="help-grid">
            {filteredGuides.map((item) => (
              <button
                key={item.title}
                className={selectedGuide === item.title ? 'active' : ''}
                onClick={() => setSelectedGuide(item.title)}
              >
                <span>
                  <CircleHelp size={22} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <i>{selectedGuide === item.title ? 'Reading now' : 'Read guide →'}</i>
              </button>
            ))}
          </div>
          <article className="help-guide">
            <div>
              <p className="panel-kicker">Step-by-step guide</p>
              <h3>{guide.title}</h3>
              <p>{guide.copy}</p>
            </div>
            <ol>
              {guide.steps.map((step, index) => (
                <li key={step}>
                  <span>{index + 1}</span>
                  <p>{step}</p>
                </li>
              ))}
            </ol>
            <footer>
              <ShieldAlert size={17} />
              <span>
                This guide is tailored to your {role}
                {role === 'Executive' ? ` · ${persona}` : ''} access.
              </span>
            </footer>
          </article>
        </div>
      ) : (
        <div className="connected-empty">
          <Search size={24} />
          <b>No matching guides</b>
          <span>Try “payroll”, “roles”, “privacy” or “getting started”.</span>
        </div>
      )}
      {supportOpen && (
        <div className="support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-title">
          <header>
            <div>
              <p className="panel-kicker">CitiSphere support</p>
              <h3 id="support-title">Contact the support team</h3>
            </div>
            <button aria-label="Close support form" onClick={() => setSupportOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <div className="support-success">
            <CircleHelp size={24} />
            <h4>Support delivery is not configured</h4>
            <p>
              This local build does not send support requests. Contact the project maintainer directly and include the
              page, task and result you expected.
            </p>
            <button className="button small" onClick={() => setSupportOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

type InviteRecord = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  employeeNumber: string;
  jobTitle: string;
  roleCode: string;
  scopeType: string;
  status: string;
  expiresAt: string;
  department?: { name: string } | null;
  delivery: { status: string; attempts: number; lastError?: string | null; sentAt?: string | null };
  activationUrl?: string;
};
type ImportPreviewRow = {
  row: number;
  email: string;
  firstName: string;
  lastName: string;
  employeeNumber: string;
  jobTitle: string;
  roleCode: string;
  scopeType: string;
  departmentCode: string;
  departmentId: string;
  departmentName: string;
  errors: string[];
};

type ImportPreview = {
  total: number;
  valid: number;
  invalid: number;
  rows: ImportPreviewRow[];
};

function CompanyAccessPage({ session }: { session: ApiSession }) {
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [message, setMessage] = useState('');
  const [activationLink, setActivationLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    employeeNumber: '',
    jobTitle: '',
    roleCode: 'EMPLOYEE',
    scopeType: 'SELF',
    departmentId: '',
  });
  const load = useCallback(async () => {
    const [invitationRows, departmentRows] = await Promise.all([
      apiGet<InviteRecord[]>('/invitations', session.accessToken),
      apiGet<Array<{ id: string; name: string; code?: string }>>('/organization/departments', session.accessToken),
    ]);
    setInvites(invitationRows);
    setDepartments(departmentRows);
  }, [session.accessToken]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((error) =>
        setMessage(error instanceof Error ? error.message : 'Unable to load company access'),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setActivationLink('');
    try {
      const result = await apiRequest<InviteRecord>(
        '/invitations',
        { method: 'POST', body: JSON.stringify(form) },
        session.accessToken,
      );
      if (result.activationUrl) setActivationLink(result.activationUrl);
      setMessage(`Invitation queued for ${result.email}.`);
      setForm({ ...form, email: '', firstName: '', lastName: '', employeeNumber: '', jobTitle: '' });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Invitation failed');
    } finally {
      setLoading(false);
    }
  }
  async function action(id: string, type: 'resend' | 'revoke') {
    setLoading(true);
    try {
      if (type === 'resend') {
        const result = await apiRequest<InviteRecord>(
          `/invitations/${id}/resend`,
          { method: 'POST' },
          session.accessToken,
        );
        if (result.activationUrl) setActivationLink(result.activationUrl);
        setMessage('A fresh one-time activation email was queued.');
      } else {
        await apiRequest(`/invitations/${id}`, { method: 'DELETE' }, session.accessToken);
        setMessage('Invitation revoked.');
      }
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update invitation');
    } finally {
      setLoading(false);
    }
  }
  async function chooseCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 100_000) {
      setMessage('CSV files must be 100 KB or smaller.');
      event.target.value = '';
      return;
    }
    try {
      const content = await file.text();
      setCsv(content);
      setFileName(file.name);
      setPreview(null);
      setMessage('CSV ready to preview.');
    } catch {
      setMessage('Unable to read this CSV file.');
    }
  }
  async function previewCsv() {
    if (!csv.trim()) return;
    setLoading(true);
    setMessage('');
    try {
      const result = await apiRequest<ImportPreview>(
        '/invitations/import/preview',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setPreview(result);
      setMessage(`${result.valid} of ${result.total} rows are ready to import.`);
    } catch (error) {
      setPreview(null);
      setMessage(error instanceof Error ? error.message : 'CSV preview failed');
    } finally {
      setLoading(false);
    }
  }
  async function importCsv() {
    if (!csv.trim() || !preview?.valid) return;
    setLoading(true);
    try {
      const result = await apiRequest<{ invited: number; failed: number }>(
        '/invitations/import',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setMessage(`${result.invited} employees invited · ${result.failed} rows need review.`);
      setCsv('');
      setFileName('');
      setPreview(null);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'CSV import failed');
    } finally {
      setLoading(false);
    }
  }
  function downloadTemplate() {
    const departmentCode = departments.find((item) => item.code)?.code || 'ENG';
    const content = [
      'email,firstName,lastName,employeeNumber,jobTitle,roleCode,scopeType,departmentCode',
      `ava@company.com,Ava,Thomas,EMP-104,Designer,EMPLOYEE,SELF,${departmentCode}`,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'citisphere-employee-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="page-surface company-access-page">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Invite-only access</p>
          <h2>Company access</h2>
          <p>
            Invite employees securely, track email delivery and keep every account inside its assigned role and scope.
          </p>
        </div>
        <span className="access-security-chip">
          <ShieldAlert size={17} /> Single-use links · 72 hours
        </span>
      </div>
      <div className="company-access-grid">
        <form className="invite-form-card" onSubmit={invite}>
          <h3>Invite an employee</h3>
          <div className="field-pair">
            <label>
              First name
              <input
                value={form.firstName}
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                required
              />
            </label>
            <label>
              Last name
              <input
                value={form.lastName}
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Work email
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </label>
          <div className="field-pair">
            <label>
              Employee number
              <input
                value={form.employeeNumber}
                onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })}
                required
              />
            </label>
            <label>
              Job title
              <input
                value={form.jobTitle}
                onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Department
            <select
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="field-pair">
            <label>
              Role
              <select
                value={form.roleCode}
                onChange={(event) => {
                  const roleCode = event.target.value;
                  setForm({ ...form, roleCode, scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : 'ORGANIZATION' });
                }}
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="HR">HR administrator</option>
                <option value="EXECUTIVE">Executive</option>
              </select>
            </label>
            <label>
              Data scope
              <select
                value={form.scopeType}
                onChange={(event) => setForm({ ...form, scopeType: event.target.value })}
                disabled={form.roleCode !== 'EXECUTIVE'}
              >
                <option value="SELF">Own records</option>
                <option value="DEPARTMENT">Selected department</option>
                <option value="ORGANIZATION">Whole organization</option>
              </select>
            </label>
          </div>
          <button className="button small" disabled={loading}>
            Create invitation & send email →
          </button>
          {message && <div className="auth-message">{message}</div>}
          {activationLink && (
            <a className="dev-activation-link" href={activationLink}>
              Open local activation link →
            </a>
          )}
        </form>
        <section className="bulk-invite-card">
          <div className="bulk-import-heading">
            <div>
              <h3>Bulk invite by CSV</h3>
              <p>Upload up to 200 employees, review every row, then send secure activation emails.</p>
            </div>
            <button type="button" className="secondary-action" onClick={downloadTemplate}>
              Download template
            </button>
          </div>
          <div className="csv-format-note">
            <b>Required columns</b>
            <code>email, firstName, lastName, employeeNumber, jobTitle, roleCode, scopeType, departmentCode</code>
            <span>Use department codes shown in Organization → Departments.</span>
          </div>
          <label className="csv-file-control">
            <span>{fileName || 'Choose employee CSV'}</span>
            <small>{fileName ? 'Select another file' : 'CSV only · maximum 100 KB'}</small>
            <input type="file" accept=".csv,text/csv" onChange={chooseCsv} />
          </label>
          <button type="button" onClick={previewCsv} disabled={loading || !csv.trim()}>
            Preview and check file
          </button>
          {preview && (
            <div className="import-preview">
              <div className="import-preview-summary">
                <span>
                  <b>{preview.total}</b>Total rows
                </span>
                <span className="valid">
                  <b>{preview.valid}</b>Ready
                </span>
                <span className={preview.invalid ? 'invalid' : ''}>
                  <b>{preview.invalid}</b>Need attention
                </span>
              </div>
              <div className="import-preview-table" role="region" aria-label="CSV import preview" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Access</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.row} className={row.errors.length ? 'has-error' : ''}>
                        <td>{row.row}</td>
                        <td>
                          <b>
                            {row.firstName} {row.lastName}
                          </b>
                          <small>
                            {row.email} · {row.employeeNumber}
                          </small>
                        </td>
                        <td>{row.departmentName || row.departmentCode || '—'}</td>
                        <td>
                          {row.roleCode} · {row.scopeType}
                        </td>
                        <td>
                          {row.errors.length ? (
                            <span className="row-errors">{row.errors.join(' · ')}</span>
                          ) : (
                            <span className="row-valid">
                              <CheckCircle2 size={15} /> Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="button import-confirm"
                onClick={importCsv}
                disabled={loading || preview.valid === 0}
              >
                Import {preview.valid} {preview.valid === 1 ? 'employee' : 'employees'} and send invitations →
              </button>
            </div>
          )}
        </section>
      </div>
      <section className="invitation-list">
        <header>
          <div>
            <h3>Invitation activity</h3>
            <p>
              {invites.filter((item) => item.status === 'PENDING').length} awaiting activation ·{' '}
              {invites.filter((item) => item.delivery.status === 'SENT').length} delivered
            </p>
          </div>
          <button onClick={() => load()}>Refresh</button>
        </header>
        {invites.length ? (
          invites.map((item) => (
            <article key={item.id}>
              <span className={`invite-status ${item.status.toLowerCase()}`}>
                <Mail size={17} />
              </span>
              <div>
                <b>
                  {item.firstName} {item.lastName}
                </b>
                <small>
                  {item.email} · {item.jobTitle}
                </small>
                <em>
                  {item.roleCode} · {item.scopeType === 'DEPARTMENT' ? item.department?.name : 'Organization'} · Email{' '}
                  {item.delivery.status.toLowerCase()}
                </em>
              </div>
              <strong>{item.status}</strong>
              <time>Expires {new Date(item.expiresAt).toLocaleString()}</time>
              {['PENDING', 'EXPIRED'].includes(item.status) && (
                <div>
                  <button onClick={() => action(item.id, 'resend')}>Resend</button>
                  {item.status === 'PENDING' && <button onClick={() => action(item.id, 'revoke')}>Revoke</button>}
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="connected-empty">
            <UserPlus size={24} />
            <b>No invitations yet</b>
            <span>Invite one employee or import a CSV to begin.</span>
          </div>
        )}
      </section>
    </section>
  );
}

export default function AccessibleWorkspace({
  initialRole,
  initialPersona = 'CEO',
  apiSession,
  onHome,
}: {
  initialRole: string;
  initialPersona?: string;
  apiSession: ApiSession | null;
  onHome: () => void;
}) {
  const role = (['Employee', 'HR', 'Executive'].includes(initialRole) ? initialRole : 'HR') as RoleName;
  const baseProfile = useMemo(
    () => (role === 'Executive' ? executivePersonas[initialPersona] || executivePersonas.CEO : roleProfiles[role]),
    [role, initialPersona],
  );
  const [branding, setBranding] = useState({ name: 'Northstar Labs', primaryColor: '#287B68' });
  const [liveIdentity, setLiveIdentity] = useState<{ firstName: string; lastName: string; jobTitle: string } | null>(
    null,
  );
  const profile = useMemo(
    () =>
      liveIdentity
        ? {
            ...baseProfile,
            name: `${liveIdentity.firstName} ${liveIdentity.lastName}`,
            initials: `${liveIdentity.firstName[0] ?? ''}${liveIdentity.lastName[0] ?? ''}`,
            position: liveIdentity.jobTitle,
          }
        : baseProfile,
    [baseProfile, liveIdentity],
  );
  const activeAssignment = apiSession?.user.assignments.find((assignment) => assignment.role === role.toUpperCase());
  const scopeLabel =
    role === 'Employee' || activeAssignment?.scope === 'SELF'
      ? 'Personal records'
      : activeAssignment?.scope === 'DEPARTMENT'
        ? 'Your authorized department'
        : 'Entire organization';
  const defaultView = role === 'Employee' ? 'Home' : 'Overview';
  const storageKey = `citisphere-demo-${role}-${role === 'Executive' ? initialPersona : profile.name}`;
  const [active, setActive] = useState(defaultView);
  const [decisionTarget, setDecisionTarget] = useState<{ view: 'Scenarios' | 'Workforce Plans'; id: string } | null>(null);
  const [restrictedView, setRestrictedView] = useState('');
  const [workspaceLens, setWorkspaceLens] = useState<'personal' | 'role'>(role === 'Employee' ? 'personal' : 'role');
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState<DrawerItem | null>(null);
  const [activity, setActivity] = useState<DemoEvent[]>([]);
  const [isMobile, setIsMobile] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [hiddenDashboard, setHiddenDashboard] = useState<DashboardPanel[]>([]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const notificationKey = `${storageKey}-read-notifications`;
  const [readNotifications, setReadNotifications] = useState<number[]>([]);
  const [apiDashboard, setApiDashboard] = useState<ApiDashboard | null>(null);
  const [apiUnread, setApiUnread] = useState<number | null>(null);
  const [apiState, setApiState] = useState<'demo' | 'loading' | 'connected' | 'failed'>(
    apiSession ? 'loading' : 'demo',
  );
  const apiConnected = apiState === 'connected';
  const unreadCount = apiUnread ?? Math.max(0, 4 - readNotifications.length);
  const dashboardKey = `${storageKey}-dashboard-panels`;
  useEffect(() => {
    const load = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(storageKey);
        setActivity(saved ? JSON.parse(saved) : []);
      } catch {}
    }, 0);
    return () => window.clearTimeout(load);
  }, [storageKey]);
  useEffect(() => {
    const load = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(notificationKey);
        setReadNotifications(saved ? JSON.parse(saved) : []);
      } catch {}
    }, 0);
    return () => window.clearTimeout(load);
  }, [notificationKey]);
  useEffect(() => {
    const load = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(dashboardKey);
        setHiddenDashboard(saved ? JSON.parse(saved) : []);
      } catch {}
    }, 0);
    return () => window.clearTimeout(load);
  }, [dashboardKey]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1080px)');
    function sync() {
      setIsMobile(media.matches);
    }
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (!apiSession) {
      setApiState('demo');
      return;
    }
    let active = true;
    setApiState('loading');
    Promise.all([
      apiGet<ApiDashboard>(`/dashboard?workspace=${role.toUpperCase()}`, apiSession.accessToken),
      apiGet<Array<{ readAt: string | null }>>('/notifications', apiSession.accessToken),
      apiGet<{ employee: { firstName: string; lastName: string; jobTitle: string } | null }>(
        '/me',
        apiSession.accessToken,
      ),
      apiGet<{ name: string; primaryColor: string }>('/organization/branding', apiSession.accessToken),
    ])
      .then(([dashboard, notifications, me, brand]) => {
        if (!active) return;
        setApiDashboard(dashboard);
        setApiUnread(notifications.filter((item) => !item.readAt).length);
        setLiveIdentity(me.employee);
        setBranding(brand);
        setApiState('connected');
      })
      .catch(() => {
        if (active) setApiState('failed');
      });
    return () => {
      active = false;
    };
  }, [apiSession, role]);
  useEffect(() => {
    if (menu && isMobile) (navigation.current?.querySelector('button') as HTMLButtonElement | null)?.focus();
  }, [menu, isMobile]);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setDrawer(null);
        setCustomizeOpen(false);
        setMenu(false);
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, []);
  const personalPrimary = role === 'Employee' ? personalNavigation.Employee : personalNavigation.Shared;
  const rolePrimary = role === 'Employee' ? personalNavigation.Employee : roleNavigation[role];
  const personalRoutes = useMemo(() => navGroups[role][0].items.concat(personalPrimary), [role, personalPrimary]);
  useEffect(() => {
    const valid = Array.from(
      new Set(
        navGroups[role]
          .flatMap((group) => group.items)
          .concat(personalPrimary, rolePrimary, ['Notifications', 'Help center']),
      ),
    );
    function sync() {
      const parts = window.location.hash.split('/');
      if (parts[0] !== `#workspace`) {
        onHome();
        return;
      }
      if (parts[1] === role.toLowerCase()) {
        const start = role === 'Executive' ? 3 : 2;
        const requested = decodeURIComponent(parts.slice(start).join('/'));
        const view = viewFromRoute(requested, valid);
        if (requested && !view) {
          setRestrictedView(requested);
          setActive(defaultView);
          return;
        }
        setRestrictedView('');
        const next = view || defaultView;
        setActive(next);
        if (role !== 'Employee' && !['Notifications', 'Help center'].includes(next))
          setWorkspaceLens(personalRoutes.includes(next) ? 'personal' : 'role');
      }
    }
    const initial = window.setTimeout(sync, 0);
    window.addEventListener('popstate', sync);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', sync);
    };
  }, [role, defaultView, onHome, personalPrimary, rolePrimary, personalRoutes]);
  function notify(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(''), 1500);
  }
  function open(view: string, recordId?: string) {
    setDecisionTarget(
      recordId && (view === 'Scenarios' || view === 'Workforce Plans') ? { view, id: recordId } : null,
    );
    setRestrictedView('');
    if (role !== 'Employee' && !['Notifications', 'Help center'].includes(view))
      setWorkspaceLens(personalRoutes.includes(view) ? 'personal' : 'role');
    setActive(view);
    setMenu(false);
    const personaPath = role === 'Executive' ? `/${encodeURIComponent(initialPersona)}` : '';
    window.history.pushState({ view }, '', `#workspace/${role.toLowerCase()}${personaPath}/${routeForView(view)}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function downloadSample(title: string, view: string) {
    const rows = [
      ['CitiSphere sample export', view],
      ['Requested item', title],
      ['Generated', new Date().toLocaleString()],
      ['Access scope', profile.scope],
      ['Data classification', 'Demo data only'],
    ];
    const content = rows
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `citisphere-${view.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify('Sample file downloaded');
  }
  function act(title: string, kind: 'action' | 'capability' | 'record', view = active) {
    const text = title.toLowerCase();
    if (text.includes('download') || text.includes('export')) {
      downloadSample(title, view);
      return;
    }
    const resolved = intentRoute(role, title, view);
    const destination =
      kind === 'record' && resolved === view
        ? role === 'Employee'
          ? 'My Profile'
          : role === 'HR'
            ? 'People'
            : 'Workforce'
        : resolved;
    open(destination);
    notify(`${destination} opened`);
  }
  function saveChange(status: string, note: string) {
    if (!drawer) return;
    const event = {
      view: drawer.view,
      title: drawer.title,
      status: note ? `${status} · ${note}` : status,
      time: 'Just now',
    };
    const next = [event, ...activity].slice(0, 20);
    setActivity(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    setDrawer(null);
    notify(`${drawer.title}: ${status}`);
  }
  function resetDemo() {
    setActivity([]);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {}
    setDrawer(null);
    notify('Demo data reset for this account');
  }
  function updateRead(next: number[]) {
    setReadNotifications(next);
    try {
      window.localStorage.setItem(notificationKey, JSON.stringify(next));
    } catch {}
  }
  function toggleDashboard(panel: DashboardPanel) {
    setHiddenDashboard((current) => {
      const next = current.includes(panel) ? current.filter((item) => item !== panel) : [...current, panel];
      try {
        window.localStorage.setItem(dashboardKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }
  function resetDashboard() {
    setHiddenDashboard([]);
    try {
      window.localStorage.removeItem(dashboardKey);
    } catch {}
    notify('Dashboard layout restored');
  }
  async function refreshWorkspace() {
    if (apiSession) {
      setApiState('loading');
      try {
        const dashboard = await apiGet<ApiDashboard>(
          `/dashboard?workspace=${role.toUpperCase()}`,
          apiSession.accessToken,
        );
        setApiDashboard(dashboard);
        setApiState('connected');
        notify('Live workspace data refreshed');
        return;
      } catch {
        setApiState('failed');
        return;
      }
    }
    notify('Sample workspace refreshed');
  }
  async function leaveWorkspace() {
    if (apiSession) {
      try {
        await apiRequest('/auth/logout', { method: 'POST' }, apiSession.accessToken);
      } catch {
      } finally {
        onHome();
      }
    } else onHome();
  }
  const isOverview = active === defaultView;
  const liveViews = [
    'My Work',
    'My Profile',
    'Security',
    'My Attendance',
    'Attendance',
    'My Leave',
    'Leave',
    'My Goals',
    'Goals',
    'My Performance',
    'Performance',
    'My Learning',
    'Learning',
    'My Pay & Benefits',
    'My Payroll',
    'Payroll',
    'My Expenses',
    'My Assets',
    'My Documents',
    'Documents',
    'People',
    'Organization Structure',
    'Departments',
    'Settings',
    'Recruitment',
    'Onboarding',
    'Attendance & Leave',
    'Assets & Expenses',
    'Payroll & Compensation',
    'Pay & Benefits',
    'Talent',
    'Offboarding',
    'Requests',
    'My Requests',
    'HR Operations',
    'Employee Relations',
    'Policies',
    'Policies & Compliance',
    'Engagement',
    'Experience',
    'My Team',
    'Workforce',
    'Insights',
    'Workload',
    'Workforce Planning',
    'Reports',
    'Audit Logs',
    'Compensation',
    'Hiring',
    'Scenario Planning',
    'Risk & Forecasting',
  ];
  const primaryItems = workspaceLens === 'personal' ? personalPrimary : rolePrimary;
  const primaryActive = (item: string) => active === item || Boolean(hubFor(role, item)?.items.includes(active));
  if (apiSession && apiState === 'failed')
    return (
      <main className="workspace-connection-error">
        <section>
          <span>
            <ShieldAlert size={30} />
          </span>
          <p className="panel-kicker">Secure connection required</p>
          <h1>Your workspace could not be loaded</h1>
          <p>
            CitiSphere did not substitute demo records for your company data. Check the API connection and try again, or
            sign out safely.
          </p>
          <div>
            <button className="button" onClick={() => void refreshWorkspace()}>
              <RefreshCw size={17} /> Try again
            </button>
            <button className="ghost-button" onClick={() => void leaveWorkspace()}>
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  return (
    <main
      className="workspace-shell accessible-workspace role-workspace"
      style={{ '--tenant-color': branding.primaryColor } as React.CSSProperties}
    >
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {isMobile && menu && (
        <button
          className="mobile-nav-backdrop"
          aria-label="Close navigation"
          onClick={() => {
            setMenu(false);
            menuButton.current?.focus();
          }}
        />
      )}
      <aside
        ref={navigation}
        className={`workspace-nav ${menu ? 'open' : ''}`}
        aria-label="Workspace navigation"
        inert={isMobile && !menu ? true : undefined}
      >
        <div className="workspace-logo">
          <Brand />
          <button
            aria-label="Close navigation"
            onClick={() => {
              setMenu(false);
              menuButton.current?.focus();
            }}
          >
            <X size={22} />
          </button>
        </div>
        <div className="role-identity">
          <span>{profile.initials}</span>
          <div>
            <small>{branding.name}</small>
            <b>{role}</b>
            <em>{profile.position}</em>
          </div>
        </div>
        <div className="workspace-switcher" aria-label="Workspace perspective">
          <small>Workspace</small>
          <div>
            <button
              className={workspaceLens === 'personal' ? 'active' : ''}
              onClick={() => {
                setWorkspaceLens('personal');
                open(role === 'Employee' ? 'Home' : 'My Space');
              }}
            >
              <UserCircle size={16} />
              <span>My Workspace</span>
            </button>
            {role !== 'Employee' && (
              <button
                className={workspaceLens === 'role' ? 'active' : ''}
                onClick={() => {
                  setWorkspaceLens('role');
                  open('Overview');
                }}
              >
                <BriefcaseBusiness size={16} />
                <span>{role === 'HR' ? 'HR Workspace' : 'Executive Workspace'}</span>
              </button>
            )}
          </div>
        </div>
        <div className="role-nav primary-role-nav" key={workspaceLens}>
          <small className="nav-kicker">{workspaceLens === 'personal' ? 'My Workspace' : `${role} Workspace`}</small>
          <nav>
            {primaryItems.map((item) => {
              const Icon = icons[item] || Sparkles;
              const selected = primaryActive(item);
              return (
                <button
                  key={item}
                  className={selected ? 'active' : ''}
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => open(item)}
                >
                  <span>
                    <Icon size={18} />
                  </span>
                  {item}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="support-nav">
          <nav>
            <button
              className={active === 'Notifications' ? 'active' : ''}
              aria-current={active === 'Notifications' ? 'page' : undefined}
              onClick={() => open('Notifications')}
            >
              <span>
                <Bell size={18} />
              </span>
              Notifications{unreadCount > 0 && <b>{unreadCount}</b>}
            </button>
            <button
              className={active === 'Help center' ? 'active' : ''}
              aria-current={active === 'Help center' ? 'page' : undefined}
              onClick={() => open('Help center')}
            >
              <span>
                <CircleHelp size={18} />
              </span>
              Help center
            </button>
          </nav>
        </div>
        <div className="workspace-user">
          <span>{profile.initials}</span>
          <div>
            <b>{profile.name}</b>
            <small>{profile.position}</small>
          </div>
          <button aria-label={apiSession ? 'Sign out' : 'Return to homepage'} onClick={leaveWorkspace}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <section
        className="workspace-main"
        inert={(isMobile && menu) || searchOpen || !!drawer || customizeOpen ? true : undefined}
      >
        <header className={`workspace-header polished-header ${isOverview ? 'overview-header' : 'compact-header'}`}>
          <div className="header-primary">
            <button ref={menuButton} className="mobile-menu" aria-label="Open navigation" onClick={() => setMenu(true)}>
              <Menu size={22} />
            </button>
            <div className="workspace-heading">
              <p className="workspace-breadcrumb">
                {branding.name} <span>/</span> {role} <span>/</span> {active}
              </p>
              <h1>{isOverview ? profile.title : active === 'My Space' ? 'My Employee Space' : active}</h1>
              <p>
                {isOverview
                  ? profile.subtitle
                  : active === 'My Space'
                    ? 'Everything about your own workday, growth and employment.'
                    : scopeLabel}
              </p>
              <div className="workspace-context">
                <i className={apiConnected ? 'connected' : ''} />
                <b>{branding.name}</b>
                <span>{active === 'My Space' || active.startsWith('My ') ? 'Personal records' : scopeLabel}</span>
              </div>
            </div>
            <div className="header-quick-actions">
              <button aria-label="Search workspace" title="Search (/)" onClick={() => setSearchOpen(true)}>
                <Search size={20} />
              </button>
              <button aria-label="Refresh workspace" title="Refresh" onClick={refreshWorkspace}>
                <RefreshCw size={18} />
              </button>
              <button
                className="notification-button"
                aria-label="Open notifications"
                onClick={() => open('Notifications')}
              >
                <Bell size={20} />
                {unreadCount > 0 && <i>{unreadCount}</i>}
              </button>
            </div>
          </div>
        </header>
        <div className="accessible-content role-content">
          {restrictedView ? (
            <section className="page-surface access-restricted">
              <span>
                <ShieldAlert size={28} />
              </span>
              <p className="panel-kicker">Role-based access</p>
              <h2>Access restricted</h2>
              <p>
                <b>{restrictedView}</b> is not available in this {role} workspace for {scopeLabel.toLowerCase()}.
              </p>
              <button className="button" onClick={() => open(defaultView)}>
                Return to my dashboard
              </button>
            </section>
          ) : isOverview && role === 'Employee' ? (
            apiSession && !apiDashboard ? (
              workflowLoading()
            ) : (
              <PersonalSpace role={role} profile={profile} apiDashboard={apiDashboard} open={open} />
            )
          ) : isOverview && apiSession ? (
            apiDashboard && (role === 'HR' || role === 'Executive') ? (
              <RoleOverview
                role={role}
                dashboard={apiDashboard}
                scopeLabel={scopeLabel}
                onOpen={open}
                onOpenRecord={(view, id) => open(view, id)}
              />
            ) : (
              workflowLoading()
            )
          ) : isOverview ? (
            <Overview
              role={role}
              persona={initialPersona}
              profile={profile}
              apiDashboard={apiDashboard}
              act={act}
              open={open}
              hidden={hiddenDashboard}
            />
          ) : active === 'My Space' ? (
            <PersonalSpace role={role} profile={profile} apiDashboard={apiDashboard} open={open} />
          ) : active === 'Scenarios' || active === 'Scenario Planning' ? (
            apiSession ? (
              <ScenarioPlanningPage initialScenarioId={decisionTarget?.view === 'Scenarios' ? decisionTarget.id : undefined} />
            ) : <StrategicPreviewPage feature="Scenarios" />
          ) : active === 'Workforce Plans' || active === 'Workforce Planning' ? (
            apiSession ? (
              <WorkforcePlanningPage
                canCreateRecruitmentDemand={apiSession.user.assignments.some(
                  (assignment) => assignment.role === 'HR' && assignment.scope === 'ORGANIZATION',
                )}
                initialPlanId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.id : undefined}
              />
            ) : <StrategicPreviewPage feature="Workforce Plans" />
          ) : active !== 'People' && hubFor(role, active) ? (
            <NavigationHub key={active} role={role} persona={initialPersona} view={active} open={open} />
          ) : active === 'Notifications' && apiSession ? (
            <LiveWorkflowPage view={active} role={role} onOpen={open} />
          ) : active === 'Notifications' || active === 'Help center' ? (
            <SupportPage
              view={active}
              role={role}
              persona={initialPersona}
              act={act}
              read={readNotifications}
              onRead={(id) =>
                updateRead(readNotifications.includes(id) ? readNotifications : [...readNotifications, id])
              }
              onMarkAll={() => updateRead([0, 1, 2, 3])}
            />
          ) : apiSession && liveViews.includes(active) ? (
            <LiveWorkflowPage view={active} role={role} onOpen={open} />
          ) : role === 'HR' && active === 'Company Access' && apiSession ? (
            <CompanyAccessPage session={apiSession} />
          ) : (
            <ModulePage
              role={role}
              persona={initialPersona}
              view={active}
              open={open}
              activity={activity}
              preview={Boolean(apiSession)}
            />
          )}
        </div>
      </section>
      {searchOpen && (
        <SearchDialog
          role={role}
          persona={role === 'Executive' ? initialPersona : ''}
          lens={workspaceLens}
          query={query}
          setQuery={setQuery}
          onClose={() => {
            setSearchOpen(false);
            setQuery('');
          }}
          onChoose={(item) => {
            setSearchOpen(false);
            setQuery('');
            if (item.type === 'Record') act(item.title, 'record', item.target);
            else open(item.target);
          }}
        />
      )}
      {drawer && (
        <ActionDrawer
          key={`${drawer.view}-${drawer.title}`}
          item={drawer}
          owner={profile.name}
          onClose={() => setDrawer(null)}
          onSave={saveChange}
          onReset={resetDemo}
        />
      )}
      {customizeOpen && (
        <DashboardCustomizer
          role={role}
          hidden={hiddenDashboard}
          onToggle={toggleDashboard}
          onReset={resetDashboard}
          onClose={() => setCustomizeOpen(false)}
        />
      )}
    </main>
  );
}
