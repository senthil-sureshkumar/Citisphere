import type { AuthContext } from '../auth/auth.types';
import { LeaveService, weekdays, weekdaysByYear } from './leave.service';

describe('leave workday calculation', () => {
  it('counts weekdays inclusively', () => {
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'))).toBe(5);
  });

  it('excludes Saturday and Sunday', () => {
    expect(weekdays(new Date('2026-09-04T00:00:00.000Z'), new Date('2026-09-07T00:00:00.000Z'))).toBe(2);
  });

  it('excludes configured company holidays', () => {
    const holidays = new Set(['2026-09-02']);
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'), holidays)).toBe(4);
  });
});

describe('leave request visibility', () => {
  it('keeps an HR user in personal scope when mine is requested', () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new LeaveService({ leaveRequest: { findMany } } as never);
    const auth = {
      sessionId: 'session-1',
      userId: 'user-1',
      organizationId: 'organization-1',
      organizationSlug: 'northstar-labs',
      employeeId: 'employee-1',
      departmentId: 'people-operations',
      displayName: 'Maya Bennett',
      email: 'maya@northstar.local',
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as AuthContext;

    service.list(auth, 'mine');

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'organization-1', employeeId: 'employee-1' },
      }),
    );
  });
});

describe('leave workflow integrity', () => {
  const auth = {
    sessionId: 'session-1',
    userId: 'hr-user',
    organizationId: 'organization-1',
    organizationSlug: 'northstar-labs',
    employeeId: 'hr-employee',
    departmentId: null,
    displayName: 'Maya Bennett',
    email: 'maya@northstar.local',
    roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
  } as AuthContext;
  const request = {
    id: 'leave-1',
    organizationId: 'organization-1',
    employeeId: 'employee-1',
    policyId: 'policy-1',
    startDate: new Date('2099-12-30'),
    endDate: new Date('2100-01-02'),
    status: 'PENDING',
    employee: { managerId: null },
    policy: { name: 'Annual leave' },
  };

  it('splits working days across calendar-year balances', () => {
    expect([...weekdaysByYear(request.startDate, request.endDate)]).toEqual([
      [2099, 2],
      [2100, 1],
    ]);
  });

  it('rejects an overlapping leave submission before changing balances', async () => {
    const tx = { leaveRequest: { findFirst: jest.fn().mockResolvedValue({ id: 'existing' }) } };
    const service = new LeaveService({
      holiday: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await expect(
      service.create(
        { ...auth, employeeId: 'employee-1' },
        { policyId: 'policy-1', startDate: '2099-12-30', endDate: '2100-01-02', reason: 'Family event' },
      ),
    ).rejects.toThrow('already overlaps');
  });

  it('releases pending balance when HR rejects a request', async () => {
    const update = jest.fn();
    const tx = {
      leaveRequest: {
        findFirst: jest.fn().mockResolvedValue(request),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...request, status: 'REJECTED' }),
      },
      holiday: { findMany: jest.fn().mockResolvedValue([]) },
      leaveBalance: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'b-2099', year: 2099 },
          { id: 'b-2100', year: 2100 },
        ]),
        update,
      },
      employee: { findFirst: jest.fn().mockResolvedValue({ userId: null }) },
      notification: { create: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const service = new LeaveService({
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await service.decide(auth, request.id, { decision: 'REJECTED', note: 'Coverage unavailable' });
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { pending: { decrement: 2 } } }));
  });

  it('prevents a duplicate decision from changing balances twice', async () => {
    const tx = {
      leaveRequest: {
        findFirst: jest.fn().mockResolvedValue(request),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      holiday: { findMany: jest.fn().mockResolvedValue([]) },
      leaveBalance: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'b-2099', year: 2099 },
          { id: 'b-2100', year: 2100 },
        ]),
        update: jest.fn(),
      },
    };
    const service = new LeaveService({
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await expect(service.decide(auth, request.id, { decision: 'APPROVED', note: '' })).rejects.toThrow(
      'already been decided',
    );
    expect(tx.leaveBalance.update).not.toHaveBeenCalled();
  });

  it('does not reveal or cancel a request from another company', async () => {
    const tx = { leaveRequest: { findFirst: jest.fn().mockResolvedValue(null) } };
    const service = new LeaveService({
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await expect(service.cancel({ ...auth, employeeId: 'employee-1' }, 'foreign-request')).rejects.toThrow('not found');
    expect(tx.leaveRequest.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-request', organizationId: 'organization-1', employeeId: 'employee-1' },
    });
  });
});
