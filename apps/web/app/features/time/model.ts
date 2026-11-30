import { ApiRequestError, apiGet } from '../../api';

export type Metrics = {
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number | null;
};
export type Shift = { id: string; name: string; start: string; end: string; graceMinutes: number };
export type Attendance = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status: string;
  metrics?: Metrics | null;
};

export function shiftNote(metrics?: Metrics | null) {
  if (!metrics) return '—';
  const parts = [
    metrics.lateMinutes ? `${metrics.lateMinutes} min late` : '',
    metrics.earlyLeaveMinutes ? `${metrics.earlyLeaveMinutes} min early` : '',
    metrics.overtimeMinutes ? `${metrics.overtimeMinutes} min overtime` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'On time';
}
export type Balance = {
  id: string;
  entitled: string;
  used: string;
  pending: string;
  year: number;
  policy: { id: string; code: string; name: string; annualDays: string; active: boolean };
};
export type LeavePolicy = { id: string; code: string; name: string; annualDays: string; active: boolean };
export type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string;
  status: string;
  createdAt: string;
  decidedAt?: string | null;
  decisionNote?: string | null;
  policy: { id?: string; code?: string; name: string; annualDays?: string };
};

export function hoursBetween(entry: Attendance, end = Date.now()) {
  return Math.max(
    0,
    ((entry.checkOutAt ? new Date(entry.checkOutAt).getTime() : end) - new Date(entry.checkInAt).getTime()) / 3_600_000,
  );
}

export function monthValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function sameMonth(value: string, month: string) {
  return value.slice(0, 7) === month;
}

export function monthRange(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
}

export async function attendanceRead<T>(path: string) {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status < 500) throw error;
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    return apiGet<T>(path);
  }
}
