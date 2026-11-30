export type InviteRecord = {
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
export type ImportPreviewRow = {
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
  teamCode: string;
  teamName: string;
  managerEmail: string;
  joinedAt: string;
  warnings: string[];
  errors: string[];
};

export type ImportPreview = {
  total: number;
  valid: number;
  invalid: number;
  warnings: number;
  rows: ImportPreviewRow[];
};
export type AccessUser = {
  id: string;
  email: string;
  status: string;
  employee: {
    id: string;
    employeeNumber: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
    departmentId: string | null;
    department?: { id: string; name: string } | null;
  };
  assignments: Array<{
    role: string;
    scope: string;
    departmentId: string | null;
    department?: { id: string; name: string } | null;
  }>;
};
