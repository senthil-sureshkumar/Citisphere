import {
  departmentScopeWhere,
  employeeScopeWhere,
  requireOrganizationHr,
  resolveOrganizationalAccess,
} from './organization-scope';

const base = {
  organizationId: 'org-a',
  employeeId: 'employee-a',
  departmentId: 'department-a',
};

describe('organizational scope authorization', () => {
  it('limits an employee to their own employee record', () => {
    const auth = { ...base, roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }] } as never;
    expect(employeeScopeWhere(auth)).toEqual({ organizationId: 'org-a', id: 'employee-a' });
    expect(departmentScopeWhere(auth)).toEqual({ organizationId: 'org-a', id: 'department-a' });
  });

  it('limits a department executive to the assigned department', () => {
    const auth = {
      ...base,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-b' }],
    } as never;
    expect(employeeScopeWhere(auth)).toEqual({ organizationId: 'org-a', departmentId: 'department-b' });
    expect(departmentScopeWhere(auth)).toEqual({ organizationId: 'org-a', id: 'department-b' });
  });

  it.each([
    ['organization executive', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }]],
    ['HR', [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }]],
  ])('grants organization scope to %s', (_label, roles) => {
    expect(employeeScopeWhere({ ...base, roles } as never)).toEqual({ organizationId: 'org-a' });
  });

  it('keeps organizationId in department filters to prevent cross-organization access', () => {
    const auth = {
      ...base,
      organizationId: 'org-b',
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
    } as never;
    expect(employeeScopeWhere(auth)).toEqual({ organizationId: 'org-b', departmentId: 'department-a' });
  });

  it('denies a department executive with no department assignment', () => {
    const auth = {
      ...base,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: null }],
    } as never;
    expect(() => resolveOrganizationalAccess(auth)).toThrow('Department scope requires an assigned department');
  });

  it('denies unsupported role and scope combinations', () => {
    const auth = { ...base, roles: [{ role: 'HR', scope: 'DEPARTMENT', departmentId: 'department-a' }] } as never;
    expect(() => resolveOrganizationalAccess(auth)).toThrow('No supported organizational scope is assigned');
  });

  it('denies missing organization context', () => {
    const auth = {
      ...base,
      organizationId: '',
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never;
    expect(() => resolveOrganizationalAccess(auth)).toThrow('Authenticated organization scope is incomplete');
  });

  it('requires HR organization scope for HR-only operations', () => {
    const hr = { ...base, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    const executive = {
      ...base,
      roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
    } as never;
    expect(requireOrganizationHr(hr)).toMatchObject({ kind: 'ORGANIZATION', role: 'HR' });
    expect(() => requireOrganizationHr(executive)).toThrow('Organization HR access is required');
  });
});
