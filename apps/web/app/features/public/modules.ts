import { Award, Clock3, HeartPulse, Sparkles, UserPlus, UserSearch, UsersRound, WalletCards } from 'lucide-react';

export const modules = [
  {
    name: 'People',
    copy: 'Maintain one governed record for every employee and employment change.',
    features: ['Profiles and job history', 'Teams, roles and documents', 'Scoped employee directory'],
    tone: 'blue',
    icon: UsersRound,
  },
  {
    name: 'Recruitment',
    copy: 'Move approved positions and applicants through a consistent hiring process.',
    features: ['Job openings and applicants', 'Interview-stage tracking', 'Offer-to-hire conversion'],
    tone: 'orange',
    icon: UserSearch,
  },
  {
    name: 'Onboarding',
    copy: 'Coordinate a new hire’s tasks, access and first-day milestones.',
    features: ['Reusable task templates', 'Owners and due dates', 'Progress and exceptions'],
    tone: 'green',
    icon: UserPlus,
  },
  {
    name: 'Attendance & Leave',
    copy: 'Keep working time, leave balances and approval decisions connected.',
    features: ['Check-in and attendance history', 'Leave requests and balances', 'Manager and HR approvals'],
    tone: 'blue',
    icon: Clock3,
  },
  {
    name: 'Payroll',
    copy: 'Prepare accurate pay inputs while separating preparation and approval duties.',
    features: ['Readiness and exception checks', 'Compensation records', 'Private employee payslips'],
    tone: 'orange',
    icon: WalletCards,
  },
  {
    name: 'Performance',
    copy: 'Turn goals, feedback and review cycles into an ongoing development record.',
    features: ['Goals and progress', 'Review cycles and feedback', 'Learning connections'],
    tone: 'green',
    icon: Award,
  },
  {
    name: 'Engagement',
    copy: 'Collect responsible employee feedback and act on meaningful team signals.',
    features: ['Pulse surveys', 'Privacy thresholds', 'Scoped engagement trends'],
    tone: 'blue',
    icon: HeartPulse,
  },
  {
    name: 'Workforce Intelligence',
    copy: 'Give leaders timely reporting that respects organization and department scope.',
    features: ['Workforce summaries', 'Role-aware reporting', 'Auditable exports'],
    tone: 'orange',
    icon: Sparkles,
  },
];
