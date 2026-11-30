import { formatDate } from '../shared/format';

export type Goal = {
  id: string;
  title: string;
  description: string;
  successCriteria?: string | null;
  source: 'PERSONAL' | 'ASSIGNED';
  progress: number;
  status: string;
  targetDate: string;
};
export type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  selfSummary?: string | null;
  managerSummary?: string | null;
  rating?: number | null;
  completedAt?: string | null;
};
export type Enrollment = { id: string; progress: number; status: string };
export type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: string;
  enrollments: Enrollment[];
};

export function dueStatus(value: string, completed: boolean) {
  if (completed) return { label: 'Completed', tone: 'success' as const };
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: 'danger' as const };
  if (days <= 7) return { label: `Due in ${days}d`, tone: 'warning' as const };
  return { label: `Due ${formatDate(value)}`, tone: 'info' as const };
}
