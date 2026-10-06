import type { RoleCode, ScopeType } from '../generated/prisma/enums';

export interface AuthContext {
  sessionId: string;
  userId: string;
  organizationId: string;
  organizationSlug: string;
  employeeId: string;
  departmentId: string | null;
  displayName: string;
  email: string;
  roles: Array<{ role: RoleCode; scope: ScopeType; departmentId: string | null }>;
}

declare module 'http' {
  interface IncomingMessage {
    auth?: AuthContext;
  }
}
