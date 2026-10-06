import { ForbiddenException } from '@nestjs/common';
import { PeopleService } from './people.service';

describe('PeopleService authorization', () => {
  const employeeAuthData = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
  };
  const employeeAuth = employeeAuthData as never;

  it('combines the requested employee id with the caller scope', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new PeopleService({ employee: { findFirst } } as never);
    await expect(service.detail(employeeAuth, 'employee-b')).rejects.toThrow('outside your scope');
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ organizationId: 'org-a', id: 'employee-a' }, { id: 'employee-b' }] },
      }),
    );
  });

  it('limits department executives to their assigned department in the database query', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new PeopleService({ employee: { findFirst } } as never);
    const departmentExecutive = {
      ...employeeAuthData,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
    } as never;
    await expect(service.detail(departmentExecutive, 'department-b-employee')).rejects.toThrow('outside your scope');
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { organizationId: 'org-a', departmentId: 'department-a' },
            { id: 'department-b-employee' },
          ],
        },
      }),
    );
  });

  it('gives organization HR organization-wide employee scope', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new PeopleService({ employee: { findMany } } as never);
    const hr = {
      ...employeeAuthData,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;
    await service.list(hr);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a' } }));
  });

  it('prevents employees changing another employee private contacts', async () => {
    const service = new PeopleService({} as never);
    await expect(service.updateContact(employeeAuth, 'employee-b', { reason: 'test' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('restricts statutory identity changes to organization HR', async () => {
    const service = new PeopleService({} as never);
    await expect(
      service.updateStatutory(employeeAuth, 'employee-a', {
        employmentType: 'PERMANENT',
        taxRegime: 'NEW',
        reason: 'unauthorized self change',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents employees from reading company invitation activity', async () => {
    const service = new PeopleService({} as never);
    await expect(service.listInvitations(employeeAuth)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects unsafe role and scope combinations before creating accounts', async () => {
    const service = new PeopleService({} as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    await expect(
      service.createInvitation(hrAuth, {
        email: 'person@example.test',
        firstName: 'Ava',
        lastName: 'Thomas',
        employeeNumber: 'EMP-104',
        jobTitle: 'Designer',
        departmentId: 'department-a',
        roleCode: 'EMPLOYEE',
        scopeType: 'ORGANIZATION',
      }),
    ).rejects.toThrow('Employee access must use self scope');
  });

  it('validates CSV structure before importing employees', async () => {
    const service = new PeopleService({} as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    await expect(service.importInvitations(hrAuth, 'email,firstName\nava@example.test,Ava')).rejects.toThrow(
      'CSV headers must include',
    );
  });

  it('previews department codes and reports duplicates before importing', async () => {
    const service = new PeopleService({
      department: { findMany: jest.fn().mockResolvedValue([{ id: 'department-a', code: 'ENG', name: 'Engineering' }]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      employee: { findMany: jest.fn().mockResolvedValue([]) },
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    const csv = [
      'email,firstName,lastName,employeeNumber,jobTitle,roleCode,scopeType,departmentCode',
      'ava@example.test,Ava,Thomas,EMP-104,Designer,EMPLOYEE,SELF,eng',
      'ava@example.test,Mia,Patel,EMP-104,Engineer,EMPLOYEE,SELF,ENG',
    ].join('\n');

    const preview = await service.previewInvitations(hrAuth, csv);

    expect(preview).toMatchObject({ total: 2, valid: 1, invalid: 1 });
    expect(preview.rows[0]).toMatchObject({ departmentId: 'department-a', departmentName: 'Engineering', errors: [] });
    expect(preview.rows[1]?.errors).toEqual(
      expect.arrayContaining(['email is duplicated in this file', 'employeeNumber is duplicated in this file']),
    );
  });

  it('rejects existing company identities and unknown department codes in preview', async () => {
    const service = new PeopleService({
      department: { findMany: jest.fn().mockResolvedValue([{ id: 'department-a', code: 'ENG', name: 'Engineering' }]) },
      user: { findMany: jest.fn().mockResolvedValue([{ email: 'existing@example.test' }]) },
      employee: { findMany: jest.fn().mockResolvedValue([{ employeeNumber: 'EMP-001' }]) },
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    const csv = [
      'email,firstName,lastName,employeeNumber,jobTitle,roleCode,scopeType,departmentCode',
      'existing@example.test,Ava,Thomas,EMP-001,Designer,EMPLOYEE,SELF,UNKNOWN',
    ].join('\n');

    const preview = await service.previewInvitations(hrAuth, csv);

    expect(preview).toMatchObject({ total: 1, valid: 0, invalid: 1 });
    expect(preview.rows[0]?.errors).toEqual(
      expect.arrayContaining([
        'email already exists in this company',
        'employeeNumber already exists in this company',
        'departmentCode UNKNOWN was not found',
      ]),
    );
  });

  it('records an effective-dated workforce fact for a tracked status change', async () => {
    const employee = {
      id: 'employee-a',
      organizationId: 'org-a',
      status: 'ACTIVE',
      departmentId: 'department-a',
      teamId: 'team-a',
      department: { name: 'Engineering' },
      team: { name: 'Platform' },
    };
    const changed = { ...employee, status: 'OFFBOARDED' };
    const factCreate = jest.fn().mockResolvedValue({ id: 'fact-a' });
    const tx = {
      employee: { update: jest.fn().mockResolvedValue(changed) },
      employeeChange: {
        create: jest.fn().mockResolvedValue({ id: 'change-a', effectiveAt: new Date('2026-10-01T00:00:00.000Z') }),
      },
      employeeWorkforceFact: { create: factCreate },
      auditLog: { create: jest.fn() },
    };
    const service = new PeopleService({
      employee: { findFirst: jest.fn().mockResolvedValue(employee) },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);
    const hr = {
      ...employeeAuthData,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;

    await service.update(hr, 'employee-a', {
      status: 'OFFBOARDED',
      effectiveAt: '2026-10-01T00:00:00.000Z',
      reason: 'Employment ended',
    });

    expect(factCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-a',
        employeeId: 'employee-a',
        eventType: 'EMPLOYMENT_END',
        active: false,
        sourceKey: 'employee-change:change-a:status',
        previousStatus: 'ACTIVE',
      }),
    });
  });
});
