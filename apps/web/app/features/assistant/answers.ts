/**
 * The help assistant's "brain": plain rules, no AI service. A question is matched to one topic, and the
 * answer comes from the same API calls the pages use, so the server decides what this person may see.
 *
 * To add a topic, add one entry to TOPICS. Order matters: the first match wins.
 * To debug a wrong answer, check which `test` matched, then the request it made in the Network tab.
 */
import { apiGet } from '../../api';
import { formatDate, plural, shortDate } from '../shared/format';
import type { RoleName } from '../workspace/workspace-role';

export type Answer = { text: string; open?: { label: string; view: string } };

type Topic = {
  test: (question: string, role: RoleName) => boolean;
  answer: (role: RoleName) => Answer | Promise<Answer>;
};

const go = (view: string, label = view) => ({ label: `Open ${label}`, view });
const says =
  (pattern: RegExp, ...roles: RoleName[]) =>
  (question: string, role: RoleName) =>
    (!roles.length || roles.includes(role)) && pattern.test(question);
const guide = (pattern: RegExp, text: string, view: string, ...roles: RoleName[]): Topic => ({
  test: says(pattern, ...roles),
  answer: () => ({ text, open: go(view) }),
});

type Balance = { entitled: number | string; used: number | string; pending: number | string; policy: { name: string } };
type Leave = { status: string };
type Holiday = { name: string; holidayDate: string };
type Attendance = { checkInAt: string; checkOutAt?: string | null } | null;
type Payslip = { netPay: number | string; run: { payDate: string } };
type ServiceRequest = { status: string };

const time = (value: string) => new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

// Words that take "'s" or follow "of/for" without naming a person: "today's attendance", "payslip for December".
const NOT_A_PERSON =
  '(?:me|my|this|last|next|the|a|an|it|that|what|where|when|how|who|here|there|today|tonight|yesterday|tomorrow|week|month|year|quarter|company|january|february|march|april|may|june|july|august|september|october|november|december)';
const SOMEONES = new RegExp(
  `\\b(?!${NOT_A_PERSON}['’])\\w+['’]s\\s+(salary|pay|payslip|leave|attendance|review|phone|address)`,
);
const PAY_OF_SOMEONE = new RegExp(`\\b(salary|pay|payslip)\\b.*\\b(of|for)\\s+(?!${NOT_A_PERSON}\\b)[a-z]+`);

const TOPICS: Topic[] = [
  {
    // Someone else's private details. The API would refuse anyway; this says why.
    test: (question) => SOMEONES.test(question) || PAY_OF_SOMEONE.test(question),
    answer: () => ({
      text: 'I only answer about your own records. Anything about another person is available only on the pages your role allows.',
    }),
  },
  guide(
    /password|two.?step|\bmfa\b|\botp\b|sign.?in code|security|session/,
    'Change your password and two-step sign-in under Security.',
    'Security',
  ),
  guide(
    /(apply|request|book|take|need|want)\b.*\bleave|\bleave\b.*(apply|request)|day off|vacation request/,
    'To ask for leave: open Leave, pick the leave type and dates, add a reason, then press Apply leave.',
    'Leave',
  ),
  {
    test: says(/holiday/),
    answer: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const next = (await apiGet<Holiday[]>('/leave/holidays'))
        .filter((item) => item.holidayDate.slice(0, 10) >= today)
        .sort((a, b) => a.holidayDate.localeCompare(b.holidayDate))
        .slice(0, 3);
      return {
        text: next.length
          ? `Next company holidays: ${next.map((item) => `${item.name} on ${shortDate(item.holidayDate)}`).join(', ')}.`
          : 'No upcoming company holidays are recorded.',
      };
    },
  },
  {
    test: says(/approv|waiting for (me|review)|pending (leave|request)/, 'HR'),
    answer: async () => {
      const pending = (await apiGet<Leave[]>('/leave/requests')).filter((item) => item.status === 'PENDING').length;
      return {
        text: `${plural(pending, 'leave request')} waiting for a decision.`,
        open: go('Attendance & Leave'),
      };
    },
  },
  {
    test: says(/leave|vacation|days off|balance/),
    answer: async () => {
      const balances = await apiGet<Balance[]>('/leave/balances');
      if (!balances.length) return { text: 'No leave balances are assigned to you yet.', open: go('Leave') };
      const lines = balances.map((item) => {
        const left = Number(item.entitled) - Number(item.used) - Number(item.pending);
        const waiting = Number(item.pending) > 0 ? ` (${item.pending} waiting for approval)` : '';
        return `${item.policy.name}: ${plural(left, 'day')} available${waiting}`;
      });
      return { text: `${lines.join('. ')}.`, open: go('Leave') };
    },
  },
  {
    test: says(/attendance|check(ed)?.?(in|out)|clock/),
    answer: async () => {
      const today = await apiGet<Attendance>('/attendance/today');
      const text = !today
        ? 'You have not checked in today. Use Check in on your Home page.'
        : today.checkOutAt
          ? `Today you checked in at ${time(today.checkInAt)} and out at ${time(today.checkOutAt)}.`
          : `You checked in at ${time(today.checkInAt)} and have not checked out yet.`;
      return { text, open: go('Attendance') };
    },
  },
  guide(
    /(run|create|prepare|approve).*(payroll|pay run)/,
    'Payroll runs are prepared by HR and approved by an executive. The person who prepares a run cannot approve it.',
    'Payroll & Compensation',
    'HR',
    'Executive',
  ),
  {
    test: says(/payslip|salary|my pay|\bpaid\b|payroll/),
    answer: async () => {
      const latest = (await apiGet<Payslip[]>('/payroll/me')).sort((a, b) =>
        b.run.payDate.localeCompare(a.run.payDate),
      )[0];
      return {
        text: latest
          ? `Your latest payslip is dated ${formatDate(latest.run.payDate)}. Open it to see the net pay and deductions.`
          : 'You have no payslips yet.',
        open: go('Payroll & Documents'),
      };
    },
  },
  guide(
    /pulse|engagement|survey/,
    'Create and close engagement pulses under Talent. Answers stay anonymous.',
    'Engagement',
    'HR',
  ),
  guide(
    /(add|new|hire|invite|onboard).*(employee|person|staff|someone)|invite/,
    'Add or invite people from the People page.',
    'People',
    'HR',
  ),
  guide(
    /department|\bteam|location|organi[sz]ation/,
    'Departments, teams and locations are under Administration.',
    'Organization Structure',
    'HR',
  ),
  guide(
    /headcount|workforce|department/,
    'Workforce shows headcount and movement as totals, without individual records.',
    'Workforce',
    'Executive',
  ),
  guide(
    /plan|scenario/,
    'Workforce Plans lists each plan, who owns it and what is waiting for a decision.',
    'Workforce Plans',
    'HR',
    'Executive',
  ),
  guide(/report|export/, 'Reports collects the workforce datasets and their sources.', 'Reports', 'HR', 'Executive'),
  {
    test: says(/request|ticket|support|letter|help desk|complaint/),
    answer: async () => {
      const open = (await apiGet<ServiceRequest[]>('/service-requests?scope=mine')).filter(
        (item) => !['RESOLVED', 'CLOSED'].includes(item.status),
      ).length;
      return {
        text: `You have ${plural(open, 'open request')}. Raise a new one for letters, payroll questions or corrections.`,
        open: go('Requests & Activity'),
      };
    },
  },
  guide(/goal|performance|review/, 'Your goals and reviews are under Goals & Performance.', 'Goals & Performance'),
  guide(/course|learn|training/, 'Your courses are under Analytics & Learning.', 'Analytics & Learning'),
  guide(/document|upload|certificate/, 'Your documents are under Payroll & Documents.', 'Payroll & Documents'),
  guide(
    /profile|address|phone|emergency|contact|email|birth/,
    'Update your contact and emergency details under My Profile.',
    'My Profile',
  ),
  guide(
    /polic|handbook|rules/,
    'Published company policies, and the ones waiting for your acknowledgement, are under Policies.',
    'Policies',
    'Employee',
  ),
];

export const suggestions: Record<RoleName, string[]> = {
  Employee: ['How much leave do I have?', 'Did I check in today?', 'When is the next holiday?'],
  HR: ['What is waiting for approval?', 'How do I add an employee?', 'How much leave do I have?'],
  Executive: ['Show workforce headcount', 'Where are the workforce plans?', 'How much leave do I have?'],
};

export async function answer(question: string, role: RoleName): Promise<Answer> {
  const normalized = question.trim().toLowerCase();
  const topic = TOPICS.find((item) => item.test(normalized, role));
  if (!topic)
    return {
      text: `I can help with leave, attendance, holidays, payslips, requests, your profile and finding pages. Try: "${suggestions[role][0]}"`,
    };
  try {
    return await topic.answer(role);
  } catch (error) {
    return { text: error instanceof Error ? error.message : 'I could not read that just now. Please try again.' };
  }
}
