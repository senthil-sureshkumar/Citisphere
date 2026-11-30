import type { PayrollRole, PayrollRun } from './types';

export type NextStep = { status: string; label: string };

const ORDER = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
const HR_LABELS: Record<string, string> = {
  DRAFT: 'Validate run',
  VALIDATING: 'Mark ready for approval',
  APPROVED: 'Mark as paid',
};

/** What this role may do next. The API still enforces order, role and separation of duties. */
export function nextStep(role: PayrollRole, status: string): NextStep | null {
  const next = ORDER[ORDER.indexOf(status) + 1];
  if (!next) return null;
  if (role === 'HR' && HR_LABELS[status]) return { status: next, label: HR_LABELS[status] };
  if (role === 'Executive' && status === 'READY') return { status: next, label: 'Approve payroll' };
  return null;
}

export function needsAction(role: PayrollRole, run: PayrollRun) {
  return nextStep(role, run.status) !== null;
}

export function waitingOn(status: string, viewer: PayrollRole) {
  if (status === 'READY')
    return viewer === 'Executive' ? 'Waiting for your approval' : 'Waiting for executive approval';
  if (status === 'APPROVED') return viewer === 'HR' ? 'Approved, ready to pay' : 'Approved';
  if (status === 'PAID') return 'Paid';
  return viewer === 'HR' ? 'HR is preparing this run' : 'Being prepared by HR';
}
