import type { PayrollRun } from './types';

export function money(value: number | string | null | undefined, currency = 'INR') {
  const raw = Number(value);
  const amount = Number.isFinite(raw) ? raw : 0;
  // Whole amounts read cleaner without ".00"; fractional amounts keep two places.
  const digits = Number.isInteger(amount) ? 0 : 2;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

/** Payroll dates are calendar dates stored at UTC midnight, so they are read in UTC to avoid a day shift. */
export function shortDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function dateTime(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function periodLabel(run: Pick<PayrollRun, 'periodStart' | 'periodEnd'>) {
  return `${shortDate(run.periodStart)} – ${shortDate(run.periodEnd)}`;
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function runTotals(run: PayrollRun) {
  if (run.totals) return run.totals;
  const gross = run.items.reduce((sum, item) => sum + Number(item.basePay) + Number(item.allowances), 0);
  const deductions = run.items.reduce((sum, item) => sum + Number(item.deductions), 0);
  const net = run.items.reduce((sum, item) => sum + Number(item.netPay), 0);
  return { gross, deductions, net };
}

export function peopleCount(count: number) {
  return `${count} ${count === 1 ? 'person' : 'people'}`;
}
