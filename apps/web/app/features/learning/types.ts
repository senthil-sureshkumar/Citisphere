export type Person = { id: string; firstName: string; lastName: string; jobTitle: string; status: string };
export type CourseStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type Enrollment = { id: string; progress: number; status: string; completedAt?: string | null };
export type Course = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: CourseStatus;
  enrollments: Enrollment[];
};
export const COURSE_STATUSES: CourseStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
