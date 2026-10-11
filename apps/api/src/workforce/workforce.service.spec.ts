import { BadRequestException } from '@nestjs/common';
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
        lifecycleTask: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'task',
            organizationId: 'org',
            assigneeUserId: 'user',
            planId: 'plan',
            plan: { id: 'plan', employeeId: 'employee', type: 'ONBOARDING', status: 'IN_PROGRESS' },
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
});
