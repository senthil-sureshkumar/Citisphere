import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { WorkforceService } from './workforce.service';

const auth: AuthContext = {
  sessionId: 'session',
  userId: 'user',
  organizationId: 'org',
  organizationSlug: 'northstar-labs',
  employeeId: 'employee',
  departmentId: 'engineering',
  displayName: 'Olivia Carter',
  email: 'olivia@northstar.local',
  roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
};

describe('WorkforceService attendance', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('prevents a second check-in on the same work date', async () => {
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        attendanceEntry: { findUnique: jest.fn().mockResolvedValue({ id: 'existing' }) },
      } as never,
      {} as never,
    );
    await expect(service.checkIn(auth, {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps a concurrent duplicate check-in database constraint to a safe client error', async () => {
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        attendanceEntry: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockRejectedValue({ code: 'P2002' }),
        },
      } as never,
      {} as never,
    );

    await expect(service.checkIn(auth, {})).rejects.toThrow('Attendance has already been started today');
  });

  it('requires check-in before check-out', async () => {
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        attendanceEntry: { findUnique: jest.fn().mockResolvedValue(null) },
      } as never,
      {} as never,
    );
    await expect(service.checkOut(auth, {})).rejects.toThrow('Check in before checking out');
  });

  it('uses the organization local calendar day for a personal check-in', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-07T20:00:00.000Z'));
    const create = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'attendance', ...data }));
    const findUnique = jest.fn().mockResolvedValue(null);
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        attendanceEntry: { findUnique, create },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as never,
      {} as never,
    );

    await service.checkIn(auth, {});

    const expectedWorkDate = new Date('2026-10-08T00:00:00.000Z');
    expect(findUnique).toHaveBeenCalledWith({
      where: {
        organizationId_employeeId_workDate: {
          organizationId: 'org',
          employeeId: 'employee',
          workDate: expectedWorkDate,
        },
      },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org',
        employeeId: 'employee',
        workDate: expectedWorkDate,
        checkInAt: new Date('2026-10-07T20:00:00.000Z'),
      }),
    });
  });

  it('checks out the same personal attendance record for the organization local day', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-07T20:30:00.000Z'));
    const update = jest.fn().mockResolvedValue({ id: 'attendance', status: 'COMPLETED' });
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        attendanceEntry: {
          findUnique: jest.fn().mockResolvedValue({ id: 'attendance', checkOutAt: null, note: null }),
          update,
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as never,
      {} as never,
    );

    await service.checkOut(auth, {});

    expect(update).toHaveBeenCalledWith({
      where: { id: 'attendance' },
      data: {
        checkOutAt: new Date('2026-10-07T20:30:00.000Z'),
        status: 'COMPLETED',
        note: null,
      },
    });
  });

  it('rejects attendance when the persisted organization timezone is invalid', async () => {
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Invalid/Timezone' }) },
        attendanceEntry: { findUnique: jest.fn() },
      } as never,
      {} as never,
    );

    await expect(service.attendanceToday(auth)).rejects.toThrow('timezone is not configured correctly');
  });

  it('returns the complete requested personal attendance range instead of truncating it to recent rows', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new WorkforceService({ attendanceEntry: { findMany } } as never, {} as never);

    await service.attendance(auth, { from: '2026-08-01', to: '2026-08-31' });

    expect(findMany).toHaveBeenCalledWith({
      where: {
        organizationId: 'org',
        employeeId: 'employee',
        workDate: {
          gte: new Date('2026-08-01T00:00:00.000Z'),
          lte: new Date('2026-08-31T23:59:59.999Z'),
        },
      },
      orderBy: { workDate: 'desc' },
    });
  });

  it('protects lifecycle template creation from employee accounts', async () => {
    const create = jest.fn();
    const service = new WorkforceService({ lifecycleTemplate: { create } } as never, {} as never);
    await expect(
      service.createLifecycleTemplate(auth, {
        code: 'STANDARD',
        name: 'Standard',
        type: 'ONBOARDING',
        tasks: [{ title: 'Welcome', offsetDays: 0 }],
      }),
    ).rejects.toThrow('Organization HR access is required');
    expect(create).not.toHaveBeenCalled();
  });

  it('limits department executives to their own personal documents', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'employee' }]);
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new WorkforceService(
      { employee: { findMany }, employeeDocument: { findFirst } } as never,
      { read: jest.fn() } as never,
    );
    const departmentHead = {
      ...auth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'engineering' }],
    } as AuthContext;
    await expect(service.documentContent(departmentHead, 'foreign-document')).rejects.toThrow('Document not found');
    expect(findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org', id: 'employee' },
      select: { id: true },
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-document', organizationId: 'org', employeeId: { in: ['employee'] } },
    });
  });

  it('limits organization executives to their own personal documents', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new WorkforceService(
      { employee: { findMany }, employeeDocument: { findMany: jest.fn().mockResolvedValue([]) } } as never,
      {} as never,
    );
    await service.documents({ ...auth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] });
    expect(findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org', id: 'employee' },
      select: { id: true },
    });
  });

  it('allows organization HR to administer employee documents in its tenant', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new WorkforceService(
      { employee: { findMany }, employeeDocument: { findMany: jest.fn().mockResolvedValue([]) } } as never,
      {} as never,
    );
    await service.documents({ ...auth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] });
    expect(findMany).toHaveBeenCalledWith({ where: { organizationId: 'org' }, select: { id: true } });
  });

  it('limits organization HR to its own documents when personal scope is requested', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'employee' }]);
    const service = new WorkforceService(
      { employee: { findMany }, employeeDocument: { findMany: jest.fn().mockResolvedValue([]) } } as never,
      {} as never,
    );

    await service.documents({ ...auth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] }, true);

    expect(findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org', id: 'employee' },
      select: { id: true },
    });
  });

  it('prevents executives from reading another employee profile photo', async () => {
    const findFirst = jest.fn();
    const service = new WorkforceService({ employeeProfilePhoto: { findFirst } } as never, {} as never);
    const executive = {
      ...auth,
      roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
    } as AuthContext;

    await expect(service.profilePhotoContent(executive, 'another-employee')).rejects.toBeInstanceOf(ForbiddenException);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('keeps HR profile photo reads inside its organization', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new WorkforceService(
      { employeeProfilePhoto: { findFirst } } as never,
      { read: jest.fn() } as never,
    );
    const hr = { ...auth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as AuthContext;

    await expect(service.profilePhotoContent(hr, 'employee-b')).rejects.toThrow('Profile photo not found');
    expect(findFirst).toHaveBeenCalledWith({ where: { organizationId: 'org', employeeId: 'employee-b' } });
  });

  it('builds personal activity only from tenant-bound self records and safe audit fields', async () => {
    const now = new Date('2026-10-12T08:00:00.000Z');
    const attendanceFindMany = jest
      .fn()
      .mockResolvedValue([{ id: 'attendance', checkInAt: now, checkOutAt: null, status: 'OPEN' }]);
    const auditFindMany = jest.fn().mockResolvedValue([{ id: 'audit', action: 'EMAIL_VERIFIED', createdAt: now }]);
    const service = new WorkforceService(
      {
        attendanceEntry: { findMany: attendanceFindMany },
        leaveRequest: { findMany: jest.fn().mockResolvedValue([]) },
        performanceGoal: { findMany: jest.fn().mockResolvedValue([]) },
        employeeDocument: { findMany: jest.fn().mockResolvedValue([]) },
        serviceRequest: { findMany: jest.fn().mockResolvedValue([]) },
        auditLog: { findMany: auditFindMany },
      } as never,
      {} as never,
    );

    const result = await service.personalActivity(auth);

    expect(attendanceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org', employeeId: 'employee' } }),
    );
    expect(auditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: 'org', actorUserId: 'user' }),
        select: { id: true, action: true, createdAt: true },
      }),
    );
    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'attendance-in-attendance', href: 'Attendance' }),
        expect.objectContaining({ id: 'account-audit', title: 'Email verified' }),
      ]),
    );
    expect(JSON.stringify(result)).not.toContain('metadata');
  });

  it('prevents attendance correction across company boundaries', async () => {
    const update = jest.fn();
    const service = new WorkforceService(
      { attendanceEntry: { findFirst: jest.fn().mockResolvedValue(null), update } } as never,
      {} as never,
    );
    const hr = { ...auth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(
      service.adjustAttendance(hr, 'foreign-entry', {
        checkInAt: '2026-09-12T08:00:00.000Z',
        checkOutAt: '2026-09-12T17:00:00.000Z',
        reason: 'Approved correction',
      }),
    ).rejects.toThrow('not found');
    expect(update).not.toHaveBeenCalled();
  });

  it('records lifecycle completion as employee change history and a workforce fact', async () => {
    const employee = {
      id: 'employee',
      organizationId: 'org',
      status: 'PREBOARDING',
      departmentId: 'engineering',
      teamId: 'platform',
      department: { name: 'Engineering' },
      team: { name: 'Platform' },
    };
    const factCreate = jest.fn();
    const tx = {
      lifecycleTask: { update: jest.fn().mockResolvedValue({ id: 'task', status: 'COMPLETE' }), count: jest.fn() },
      lifecyclePlan: { update: jest.fn() },
      employee: {
        findFirst: jest.fn().mockResolvedValue(employee),
        update: jest.fn().mockResolvedValue({ ...employee, status: 'ACTIVE' }),
      },
      employeeChange: { create: jest.fn().mockResolvedValue({ id: 'change', effectiveAt: new Date() }) },
      employeeWorkforceFact: { create: factCreate },
      auditLog: { create: jest.fn() },
    };
    tx.lifecycleTask.count.mockResolvedValue(0);
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        lifecycleTask: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'task',
            organizationId: 'org',
            assigneeUserId: 'user',
            planId: 'plan',
            plan: {
              id: 'plan',
              employeeId: 'employee',
              type: 'ONBOARDING',
              status: 'IN_PROGRESS',
              targetDate: new Date('2026-01-01T00:00:00.000Z'),
            },
          }),
        },
        $transaction: jest.fn((callback) => callback(tx)),
      } as never,
      {} as never,
    );

    await service.updateLifecycleTask(auth, 'task', { status: 'COMPLETE' });

    expect(factCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employeeId: 'employee',
        eventType: 'STATUS_CHANGE',
        active: true,
        source: 'LIFECYCLE_COMPLETION',
      }),
    });
  });

  it('atomically offboards employment, revokes access and records the exit fact on the effective date', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-20T06:00:00.000Z'));
    const employee = {
      id: 'employee',
      userId: 'employee-user',
      organizationId: 'org',
      status: 'ACTIVE',
      departmentId: 'engineering',
      teamId: 'platform',
      department: { name: 'Engineering' },
      team: { name: 'Platform' },
    };
    const userUpdate = jest.fn();
    const sessionDeleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const factCreate = jest.fn();
    const auditCreate = jest.fn();
    const tx = {
      lifecycleTask: {
        update: jest.fn().mockResolvedValue({ id: 'task', status: 'COMPLETE' }),
        count: jest.fn(() => 0),
      },
      lifecyclePlan: { update: jest.fn() },
      employee: {
        findFirst: jest.fn().mockResolvedValue(employee),
        update: jest.fn().mockResolvedValue({ ...employee, status: 'OFFBOARDED' }),
      },
      employeeChange: { create: jest.fn().mockResolvedValue({ id: 'exit-change' }) },
      employeeWorkforceFact: { create: factCreate },
      user: { update: userUpdate },
      roleAssignment: { count: jest.fn().mockResolvedValue(0) },
      session: { deleteMany: sessionDeleteMany },
      passwordResetToken: { updateMany: jest.fn() },
      otpChallenge: { updateMany: jest.fn() },
      auditLog: { create: auditCreate },
    };
    const transaction = jest.fn((callback) => callback(tx));
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        lifecycleTask: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'task',
            status: 'IN_PROGRESS',
            assigneeUserId: 'user',
            planId: 'plan',
            plan: {
              id: 'plan',
              employeeId: 'employee',
              type: 'OFFBOARDING',
              status: 'IN_PROGRESS',
              targetDate: new Date('2026-10-20T00:00:00.000Z'),
            },
          }),
        },
        $transaction: transaction,
      } as never,
      {} as never,
    );

    await service.updateLifecycleTask(
      { ...auth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] },
      'task',
      { status: 'COMPLETE' },
    );

    expect(userUpdate).toHaveBeenCalledWith({ where: { id: 'employee-user' }, data: { status: 'SUSPENDED' } });
    expect(sessionDeleteMany).toHaveBeenCalledWith({ where: { userId: 'employee-user' } });
    expect(factCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ eventType: 'EMPLOYMENT_END', active: false, source: 'LIFECYCLE_COMPLETION' }),
    });
    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'OFFBOARDING_ACCESS_REVOKED',
        metadata: expect.objectContaining({ sessionsRevoked: 2 }),
      }),
    });
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('does not finalize an offboarding plan before its organization-local effective date', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-20T06:00:00.000Z'));
    const employeeUpdate = jest.fn();
    const service = new WorkforceService(
      {
        organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
        lifecycleTask: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'task',
            status: 'IN_PROGRESS',
            assigneeUserId: 'user',
            planId: 'plan',
            plan: {
              employeeId: 'employee',
              type: 'OFFBOARDING',
              status: 'IN_PROGRESS',
              targetDate: new Date('2026-10-21T00:00:00.000Z'),
            },
          }),
        },
        $transaction: jest.fn((callback) =>
          callback({
            lifecycleTask: { update: jest.fn(), count: jest.fn(() => 0) },
            employee: { update: employeeUpdate },
          }),
        ),
      } as never,
      {} as never,
    );

    await expect(
      service.updateLifecycleTask(
        { ...auth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] },
        'task',
        { status: 'COMPLETE' },
      ),
    ).rejects.toThrow('effective date');
    expect(employeeUpdate).not.toHaveBeenCalled();
  });

  it('treats repeated completion of a completed lifecycle task as an idempotent no-op', async () => {
    const transaction = jest.fn();
    const service = new WorkforceService(
      {
        lifecycleTask: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'task',
            status: 'COMPLETE',
            assigneeUserId: 'user',
            planId: 'plan',
            plan: { employeeId: 'employee', type: 'OFFBOARDING', status: 'COMPLETE' },
          }),
        },
        $transaction: transaction,
      } as never,
      {} as never,
    );

    await expect(service.updateLifecycleTask(auth, 'task', { status: 'COMPLETE' })).resolves.toMatchObject({
      id: 'task',
      status: 'COMPLETE',
    });
    expect(transaction).not.toHaveBeenCalled();
  });
});
