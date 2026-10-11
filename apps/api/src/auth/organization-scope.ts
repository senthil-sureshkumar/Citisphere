import { ForbiddenException } from '@nestjs/common';
import type { AuthContext } from './auth.types';

type SupportedRole = 'EMPLOYEE' | 'HR' | 'EXECUTIVE';

export type OrganizationalAccess =
  | { kind: 'SELF'; role: 'EMPLOYEE'; organizationId: string; employeeId: string }
  | { kind: 'DEPARTMENT'; role: 'EXECUTIVE'; organizationId: string; employeeId: string; departmentId: string }
  | { kind: 'ORGANIZATION'; role: 'HR' | 'EXECUTIVE'; organizationId: string; employeeId: string };

const allRoles: SupportedRole[] = ['EMPLOYEE', 'HR', 'EXECUTIVE'];

export function resolveOrganizationalAccess(
  auth: AuthContext,
  allowedRoles: SupportedRole[] = allRoles,
): OrganizationalAccess {
  if (!auth.organizationId || !auth.employeeId)
    throw new ForbiddenException('Authenticated organization scope is incomplete');

  const assignments = auth.roles.filter((entry) => allowedRoles.includes(entry.role));
  const organizationHr = assignments.find((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
  if (organizationHr)
    return { kind: 'ORGANIZATION', role: 'HR', organizationId: auth.organizationId, employeeId: auth.employeeId };

  const organizationExecutive = assignments.find(
    (entry) => entry.role === 'EXECUTIVE' && entry.scope === 'ORGANIZATION',
  );
  if (organizationExecutive)
    return {
      kind: 'ORGANIZATION',
      role: 'EXECUTIVE',
      organizationId: auth.organizationId,
      employeeId: auth.employeeId,
    };

  const departmentExecutive = assignments.find((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT');
  if (departmentExecutive) {
    if (!departmentExecutive.departmentId)
      throw new ForbiddenException('Department scope requires an assigned department');
    return {
      kind: 'DEPARTMENT',
      role: 'EXECUTIVE',
      organizationId: auth.organizationId,
      employeeId: auth.employeeId,
      departmentId: departmentExecutive.departmentId,
    };
  }

  const employee = assignments.find((entry) => entry.role === 'EMPLOYEE' && entry.scope === 'SELF');
  if (employee)
    return { kind: 'SELF', role: 'EMPLOYEE', organizationId: auth.organizationId, employeeId: auth.employeeId };

  throw new ForbiddenException('No supported organizational scope is assigned');
}

export function employeeScopeWhere(auth: AuthContext, allowedRoles: SupportedRole[] = allRoles) {
  const access = resolveOrganizationalAccess(auth, allowedRoles);
  if (access.kind === 'ORGANIZATION') return { organizationId: access.organizationId };
  if (access.kind === 'DEPARTMENT') return { organizationId: access.organizationId, departmentId: access.departmentId };
  return { organizationId: access.organizationId, id: access.employeeId };
}

export function departmentScopeWhere(auth: AuthContext, allowedRoles: SupportedRole[] = allRoles) {
  const access = resolveOrganizationalAccess(auth, allowedRoles);
  if (access.kind === 'ORGANIZATION') return { organizationId: access.organizationId };
  if (access.kind === 'DEPARTMENT') return { organizationId: access.organizationId, id: access.departmentId };
  return {
    organizationId: access.organizationId,
    ...(auth.departmentId ? { id: auth.departmentId } : { id: '__no_department__' }),
  };
}

export function requireOrganizationHr(auth: AuthContext) {
  if (!auth.organizationId || !auth.employeeId)
    throw new ForbiddenException('Authenticated organization scope is incomplete');
  if (!hasOrganizationHrAccess(auth)) throw new ForbiddenException('Organization HR access is required');
  return {
    kind: 'ORGANIZATION' as const,
    role: 'HR' as const,
    organizationId: auth.organizationId,
    employeeId: auth.employeeId,
  };
}

export function hasOrganizationHrAccess(auth: AuthContext) {
  return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
}
