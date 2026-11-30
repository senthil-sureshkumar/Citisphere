export type Department = { id: string; name: string };
export type Person = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  department?: Department | null;
};
export type Job = {
  id: string;
  title: string;
  location: string;
  employmentType: string;
  headcount: number;
  status: string;
  department?: Department | null;
  recruitmentDemand?: { id: string; requiredHeadcount: number; workforcePlan: { id: string; name: string } } | null;
  _count: { applications: number };
};
export type Application = {
  id: string;
  stage: string;
  convertedAt?: string | null;
  employee?: { id: string; employeeNumber: string; status: string } | null;
  candidate: { firstName: string; lastName: string; email: string; source: string };
  jobOpening: { id: string; title: string; departmentId?: string | null; department?: Department | null };
};
export type OnboardingTemplate = {
  id: string;
  name: string;
  type: 'ONBOARDING' | 'OFFBOARDING';
  active: boolean;
  tasks: Array<{ id: string }>;
};

export const STAGES = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'] as const;
export type Stage = (typeof STAGES)[number];
