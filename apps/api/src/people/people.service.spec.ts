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
          AND: [{ organizationId: 'org-a', departmentId: 'department-a' }, { id: 'department-b-employee' }],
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

  it('rejects an invalid self-service date of birth before persistence', async () => {
    const service = new PeopleService({
      employee: { findFirst: jest.fn().mockResolvedValue({ id: 'employee-a' }) },
    } as never);
    await expect(
      service.updateContact(employeeAuth, 'employee-a', {
        dateOfBirth: '2999-01-01',
        reason: 'Employee self-service update',
      }),
    ).rejects.toThrow('Date of birth must be a valid past date');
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

  it('allows HR to reissue a revoked invitation with a new token while preserving the existing account', async () => {
    const invitationUpdate = jest.fn().mockResolvedValue({});
    const auditCreate = jest.fn().mockResolvedValue({});
    const transaction = jest.fn().mockResolvedValue([]);
    const service = new PeopleService({
      invitation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'invite-a',
          organizationId: 'org-a',
          email: 'person@example.test',
          status: 'REVOKED',
        }),
        update: invitationUpdate,
      },
      emailOutbox: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) },
      user: {
        findUnique: jest.fn().mockResolvedValue({ employee: { firstName: 'Ava' } }),
      },
      organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Northstar' }) },
      auditLog: { create: auditCreate },
      $transaction: transaction,
    } as never);
    const hrAuth = {
      ...employeeAuthData,
      organizationSlug: 'northstar',
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;

    await service.resendInvitation(hrAuth, 'invite-a');

    expect(transaction).toHaveBeenCalled();
    expect(invitationUpdate).toHaveBeenCalledWith({
      where: { id: 'invite-a' },
      data: expect.objectContaining({ status: 'PENDING', acceptedAt: null, tokenHash: expect.any(String) }),
    });
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'INVITATION_REISSUED', resourceId: 'invite-a' }),
    });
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

  it('applies the same role and scope validation to direct employee creation', async () => {
    const userFind = jest.fn();
    const service = new PeopleService({ user: { findUnique: userFind } } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;

    await expect(
      service.create(hrAuth, {
        employeeNumber: 'EMP-105',
        firstName: 'Ava',
        lastName: 'Thomas',
        workEmail: 'person@example.test',
        jobTitle: 'Designer',
        departmentId: 'department-a',
        role: 'EMPLOYEE',
        scope: 'ORGANIZATION',
      }),
    ).rejects.toThrow('People creation always provisions Employee access with self scope');
    expect(userFind).not.toHaveBeenCalled();
  });

  it('enforces the active subscription employee limit inside the creation transaction', async () => {
    const userCreate = jest.fn();
    const service = new PeopleService({
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'department-a' }) },
      organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Northstar' }) },
      $transaction: jest.fn((callback) =>
        callback({
          subscription: { findFirst: jest.fn().mockResolvedValue({ employeeLimit: 25 }) },
          employee: { count: jest.fn().mockResolvedValue(25) },
          user: { create: userCreate },
        }),
      ),
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;

    await expect(
      service.create(hrAuth, {
        employeeNumber: 'EMP-106',
        firstName: 'Ava',
        lastName: 'Thomas',
        workEmail: 'new@example.test',
        jobTitle: 'Designer',
        departmentId: 'department-a',
        role: 'EMPLOYEE',
        scope: 'SELF',
      }),
    ).rejects.toThrow('employee plan limit');
    expect(userCreate).not.toHaveBeenCalled();
  });

  it('provisions current-year leave balances with a newly invited employee', async () => {
    const leaveBalanceCreateMany = jest.fn().mockResolvedValue({ count: 1 });
    const employee = {
      id: 'employee-new',
      organizationId: 'org-a',
      employeeNumber: 'EMP-107',
      firstName: 'Ava',
      lastName: 'Thomas',
      workEmail: 'ava@example.test',
      jobTitle: 'Designer',
      departmentId: 'department-a',
      teamId: null,
      managerId: null,
      locationId: null,
      status: 'PREBOARDING',
      joinedAt: new Date('2026-11-01T00:00:00.000Z'),
      department: { name: 'Engineering' },
      team: null,
    };
    const tx = {
      subscription: { findFirst: jest.fn().mockResolvedValue({ employeeLimit: 25 }) },
      employee: { count: jest.fn().mockResolvedValue(5), create: jest.fn().mockResolvedValue(employee) },
      user: { create: jest.fn().mockResolvedValue({ id: 'user-new' }) },
      leavePolicy: { findMany: jest.fn().mockResolvedValue([{ id: 'policy-a', annualDays: 18 }]) },
      leaveBalance: { createMany: leaveBalanceCreateMany },
      employeeWorkforceFact: { create: jest.fn().mockResolvedValue({}) },
      roleAssignment: { create: jest.fn().mockResolvedValue({}) },
      invitation: { create: jest.fn().mockResolvedValue({ id: 'invitation-new' }) },
      emailOutbox: { create: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new PeopleService({
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'department-a' }) },
      organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Northstar' }) },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);
    const hrAuth = {
      ...employeeAuthData,
      organizationSlug: 'northstar-labs',
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;

    await service.create(hrAuth, {
      employeeNumber: 'EMP-107',
      firstName: 'Ava',
      lastName: 'Thomas',
      workEmail: 'ava@example.test',
      jobTitle: 'Designer',
      departmentId: 'department-a',
      joinedAt: '2026-11-01',
      role: 'EMPLOYEE',
      scope: 'SELF',
    });

    expect(leaveBalanceCreateMany).toHaveBeenCalledWith({
      data: [
        {
          organizationId: 'org-a',
          employeeId: 'employee-new',
          policyId: 'policy-a',
          year: 2026,
          entitled: 18,
        },
      ],
    });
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
      team: { findMany: jest.fn().mockResolvedValue([]) },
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
      team: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([{ email: 'existing@example.test' }]) },
      employee: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'employee-a', employeeNumber: 'EMP-001', workEmail: 'manager@example.test' }]),
      },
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

  it('keeps bulk provisioning at Employee self scope and validates team, manager and joining date references', async () => {
    const service = new PeopleService({
      department: { findMany: jest.fn().mockResolvedValue([{ id: 'department-a', code: 'ENG', name: 'Engineering' }]) },
      team: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'team-a', code: 'PLATFORM', name: 'Platform', departmentId: 'department-a' }]),
      },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      employee: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'manager-a', employeeNumber: 'EMP-001', workEmail: 'manager@example.test' }]),
      },
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    const csv = [
      'email,firstName,lastName,employeeNumber,jobTitle,departmentCode,teamCode,managerEmail,joiningDate,roleCode,scopeType',
      'ava@example.test,Ava,Thomas,EMP-104,Designer,ENG,PLATFORM,manager@example.test,2026-11-01,EMPLOYEE,SELF',
      'mia@example.test,Mia,Patel,EMP-105,Director,ENG,PLATFORM,missing@example.test,not-a-date,EXECUTIVE,ORGANIZATION',
    ].join('\n');

    const preview = await service.previewInvitations(hrAuth, csv);

    expect(preview).toMatchObject({ total: 2, valid: 1, invalid: 1, warnings: 0 });
    expect(preview.rows[0]).toMatchObject({
      roleCode: 'EMPLOYEE',
      scopeType: 'SELF',
      teamId: 'team-a',
      managerId: 'manager-a',
      joinedAt: '2026-11-01',
      errors: [],
    });
    expect(preview.rows[1]?.errors).toEqual(
      expect.arrayContaining([
        'Bulk import provisions EMPLOYEE with SELF scope; assign elevated access in Company Access',
        'managerEmail missing@example.test was not found in this company',
        'joiningDate is invalid',
      ]),
    );
  });

  it('imports only preview-valid rows with Employee self access and reports row failures independently', async () => {
    const auditCreate = jest.fn();
    const service = new PeopleService({ auditLog: { create: auditCreate } } as never);
    jest.spyOn(service, 'previewInvitations').mockResolvedValue({
      total: 3,
      valid: 2,
      invalid: 1,
      warnings: 0,
      rows: [
        {
          row: 2,
          email: 'valid@example.test',
          firstName: 'Valid',
          lastName: 'Person',
          employeeNumber: 'EMP-201',
          jobTitle: 'Engineer',
          departmentCode: 'ENG',
          departmentId: 'department-a',
          departmentName: 'Engineering',
          teamCode: '',
          teamId: '',
          teamName: '',
          managerEmail: '',
          managerId: '',
          joinedAt: '2026-11-01',
          roleCode: 'EMPLOYEE',
          scopeType: 'SELF',
          warnings: [],
          errors: [],
        },
        {
          row: 3,
          email: 'race@example.test',
          firstName: 'Race',
          lastName: 'Conflict',
          employeeNumber: 'EMP-202',
          jobTitle: 'Engineer',
          departmentCode: 'ENG',
          departmentId: 'department-a',
          departmentName: 'Engineering',
          teamCode: '',
          teamId: '',
          teamName: '',
          managerEmail: '',
          managerId: '',
          joinedAt: '',
          roleCode: 'EMPLOYEE',
          scopeType: 'SELF',
          warnings: [],
          errors: [],
        },
        {
          row: 4,
          email: 'invalid@example.test',
          firstName: 'Invalid',
          lastName: 'Person',
          employeeNumber: 'EMP-203',
          jobTitle: 'Engineer',
          departmentCode: 'UNKNOWN',
          departmentId: '',
          departmentName: '',
          teamCode: '',
          teamId: '',
          teamName: '',
          managerEmail: '',
          managerId: '',
          joinedAt: '',
          roleCode: 'EMPLOYEE',
          scopeType: 'SELF',
          warnings: [],
          errors: ['departmentCode UNKNOWN was not found'],
        },
      ],
    });
    const createInvitation = jest
      .spyOn(service, 'createInvitation')
      .mockResolvedValueOnce({ id: 'invite-a' } as never)
      .mockRejectedValueOnce(new Error('capacity changed'));
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;

    const result = await service.importInvitations(hrAuth, 'ignored-by-preview-spy');

    expect(result).toEqual({
      invited: 1,
      failed: 2,
      errors: [
        { row: 4, message: 'departmentCode UNKNOWN was not found' },
        { row: 3, message: 'capacity changed' },
      ],
    });
    expect(createInvitation).toHaveBeenNthCalledWith(
      1,
      hrAuth,
      expect.objectContaining({ roleCode: 'EMPLOYEE', scopeType: 'SELF' }),
    );
    expect(createInvitation).toHaveBeenNthCalledWith(
      2,
      hrAuth,
      expect.objectContaining({ roleCode: 'EMPLOYEE', scopeType: 'SELF' }),
    );
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'EMPLOYEE_IMPORT_COMPLETED',
        metadata: { total: 3, invited: 1, failed: 2 },
      }),
    });
  });

  it('updates leadership authority inside the tenant, preserves Employee self access and revokes sessions', async () => {
    const assignmentDelete = jest.fn();
    const assignmentCreate = jest.fn();
    const sessionDelete = jest.fn();
    const auditCreate = jest.fn();
    const service = new PeopleService({
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'user-b',
          email: 'leader@example.test',
          employee: { id: 'employee-b' },
          assignments: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
        }),
      },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'department-a' }) },
      $transaction: jest.fn((callback) =>
        callback({
          roleAssignment: { deleteMany: assignmentDelete, create: assignmentCreate },
          invitation: { updateMany: jest.fn() },
          session: { deleteMany: sessionDelete },
          auditLog: { create: auditCreate },
        }),
      ),
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;

    await service.updateUserAccess(hrAuth, 'user-b', {
      roleCode: 'EXECUTIVE',
      scopeType: 'DEPARTMENT',
      departmentId: 'department-a',
    });

    expect(assignmentCreate).toHaveBeenNthCalledWith(1, {
      data: { organizationId: 'org-a', userId: 'user-b', role: 'EMPLOYEE', scope: 'SELF' },
    });
    expect(assignmentCreate).toHaveBeenNthCalledWith(2, {
      data: {
        organizationId: 'org-a',
        userId: 'user-b',
        role: 'EXECUTIVE',
        scope: 'DEPARTMENT',
        departmentId: 'department-a',
      },
    });
    expect(sessionDelete).toHaveBeenCalledWith({ where: { organizationId: 'org-a', userId: 'user-b' } });
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'USER_ACCESS_UPDATED', resourceId: 'user-b' }),
    });
  });

  it('rejects a department executive assignment that names another tenant department', async () => {
    const transaction = jest.fn();
    const service = new PeopleService({
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'user-b',
          email: 'leader@example.test',
          employee: { id: 'employee-b' },
          assignments: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
        }),
      },
      department: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: transaction,
    } as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;

    await expect(
      service.updateUserAccess(hrAuth, 'user-b', {
        roleCode: 'EXECUTIVE',
        scopeType: 'DEPARTMENT',
        departmentId: 'other-tenant-department',
      }),
    ).rejects.toThrow('department in this organization');
    expect(transaction).not.toHaveBeenCalled();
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
      employeeWorkforceFact: { create: factCreate, findFirst: jest.fn().mockResolvedValue(null) },
      auditLog: { create: jest.fn() },
    };
    const service = new PeopleService({
      organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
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

  it('revokes linked account access when HR directly records an employee as offboarded', async () => {
    const employee = {
      id: 'employee-a',
      userId: 'user-a',
      organizationId: 'org-a',
      status: 'ACTIVE',
      departmentId: 'department-a',
      teamId: null,
      department: { name: 'Engineering' },
      team: null,
    };
    const changed = { ...employee, status: 'OFFBOARDED' };
    const userUpdate = jest.fn();
    const sessionDeleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const auditCreate = jest.fn();
    const tx = {
      employee: { update: jest.fn().mockResolvedValue(changed) },
      employeeChange: { create: jest.fn().mockResolvedValue({ id: 'change-a', effectiveAt: new Date() }) },
      roleAssignment: { count: jest.fn().mockResolvedValue(0) },
      employeeWorkforceFact: { create: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
      user: { update: userUpdate },
      session: { deleteMany: sessionDeleteMany },
      passwordResetToken: { updateMany: jest.fn() },
      otpChallenge: { updateMany: jest.fn() },
      auditLog: { create: auditCreate },
    };
    const service = new PeopleService({
      organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
      employee: { findFirst: jest.fn().mockResolvedValue(employee) },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);
    const hr = {
      ...employeeAuthData,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;

    await service.update(hr, 'employee-a', {
      status: 'OFFBOARDED',
      effectiveAt: '2026-10-20T00:00:00.000Z',
      reason: 'Employment ended',
    });

    expect(userUpdate).toHaveBeenCalledWith({ where: { id: 'user-a' }, data: { status: 'SUSPENDED' } });
    expect(sessionDeleteMany).toHaveBeenCalledWith({ where: { userId: 'user-a' } });
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'EMPLOYEE_ACCESS_REVOKED', resourceId: 'user-a' }),
    });
  });

  it('does not revoke access for a future-effective direct offboarding change', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-20T06:00:00.000Z'));
    const transaction = jest.fn();
    const service = new PeopleService({
      organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
      employee: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'employee-a',
          userId: 'user-a',
          organizationId: 'org-a',
          status: 'ACTIVE',
          departmentId: 'department-a',
          teamId: null,
          department: { name: 'Engineering' },
          team: null,
        }),
      },
      $transaction: transaction,
    } as never);
    const hr = {
      ...employeeAuthData,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never;

    await expect(
      service.update(hr, 'employee-a', {
        status: 'OFFBOARDED',
        effectiveAt: '2026-10-21T00:00:00.000Z',
        reason: 'Future scheduled exit',
      }),
    ).rejects.toThrow('organization-local effective date');
    expect(transaction).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
