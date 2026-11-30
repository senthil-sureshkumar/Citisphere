export type Person = { id: string; firstName: string; lastName: string; jobTitle: string; status: string };
type Who = Pick<Person, 'id' | 'firstName' | 'lastName' | 'jobTitle'>;
export type Goal = {
  id: string;
  title: string;
  description: string;
  successCriteria?: string | null;
  progress: number;
  status: string;
  targetDate: string;
  employee: Who;
};
export type ReviewStatus = 'NOT_STARTED' | 'SELF_REVIEW' | 'MANAGER_REVIEW' | 'COMPLETE';
export type Review = {
  id: string;
  cycleName: string;
  status: ReviewStatus;
  dueDate: string;
  selfSummary?: string | null;
  managerSummary?: string | null;
  rating?: number | null;
  completedAt?: string | null;
  employee: Who;
};
export const NEXT_REVIEW_STATUS: Record<ReviewStatus, ReviewStatus | null> = {
  NOT_STARTED: 'SELF_REVIEW',
  SELF_REVIEW: 'MANAGER_REVIEW',
  MANAGER_REVIEW: 'COMPLETE',
  COMPLETE: null,
};
