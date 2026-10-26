import { InsightsService } from './insights.service';

describe('InsightsService scope enforcement', () => {
  const baseAuth = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    departmentId: 'department-a',
    roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
  };

  function prismaMock() {
    return {
      organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'Asia/Kolkata' }) },
      employee: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'employee-a', status: 'ACTIVE', departmentId: 'department-a', teamId: 'team-a' }]),
      },
      department: { findMany: jest.fn().mockResolvedValue([]) },
      team: { findMany: jest.fn().mockResolvedValue([]) },
      jobOpening: { count: jest.fn().mockResolvedValue(0) },
      jobApplication: { findMany: jest.fn().mockResolvedValue([]) },
      leaveRequest: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      engagementPulse: { findMany: jest.fn().mockResolvedValue([]) },
      performanceGoal: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      performanceReview: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      attendanceEntry: { findMany: jest.fn().mockResolvedValue([]) },
      payrollItem: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { netPay: null }, _count: { _all: 0 } }),
      },
      auditLog: { findMany: jest.fn().mockResolvedValue([]) },
    };
  }

  it('denies employees access even when the service is called directly', async () => {
    const prisma = prismaMock();
    const employee = {
      ...baseAuth,
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never;
    await expect(new InsightsService(prisma as never).summary(employee)).rejects.toThrow(
      'No supported organizational scope is assigned',
    );
    expect(prisma.employee.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ['HR', [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }]],
    ['organization executive', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }]],
  ])('preserves organization-wide audit activity for %s', async (_label, roles) => {
    const prisma = prismaMock();
    await new InsightsService(prisma as never).summary({ ...baseAuth, roles } as never);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a' } }),
    );
  });

  it('does not query or return organization-wide audit events for a department executive', async () => {
    const prisma = prismaMock();
    const departmentExecutive = {
      ...baseAuth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
    } as never;
    const result = await new InsightsService(prisma as never).summary(departmentExecutive);
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
    expect(result.audit).toEqual([]);
    expect(prisma.employee.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-a', departmentId: 'department-a' },
      select: { id: true, status: true, departmentId: true, teamId: true },
    });
    expect(prisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', departmentId: 'department-a' } }),
    );
  });

  it('uses the authenticated organization in every top-level scoped query', async () => {
    const prisma = prismaMock();
    const organizationExecutive = {
      ...baseAuth,
      organizationId: 'org-b',
      roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
    } as never;
    await new InsightsService(prisma as never).summary(organizationExecutive);
    expect(prisma.employee.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-b' },
      select: { id: true, status: true, departmentId: true, teamId: true },
    });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-b' } }),
    );
  });

  it('calculates explainable trends from stored scoped records', async () => {
    const prisma = prismaMock();
    prisma.department.findMany.mockResolvedValue([{ id: 'department-a', name: 'Engineering' }]);
    prisma.team.findMany.mockResolvedValue([{ id: 'team-a', name: 'Platform', departmentId: 'department-a' }]);
    prisma.attendanceEntry.findMany.mockResolvedValue([
      { workDate: new Date('2026-09-10T00:00:00.000Z'), checkOutAt: new Date('2026-09-10T17:00:00.000Z') },
      { workDate: new Date('2026-09-10T00:00:00.000Z'), checkOutAt: null },
    ]);
    prisma.leaveRequest.findMany.mockResolvedValue([
      { startDate: new Date('2026-09-11T00:00:00.000Z'), days: 2, status: 'APPROVED' },
      { startDate: new Date('2026-09-11T00:00:00.000Z'), days: 1, status: 'PENDING' },
    ]);
    prisma.engagementPulse.findMany.mockResolvedValue([
      {
        id: 'pulse-a',
        title: 'Pulse',
        minimumResponses: 2,
        responses: [
          { score: 4, createdAt: new Date('2026-09-12T08:00:00.000Z') },
          { score: 2, createdAt: new Date('2026-09-12T09:00:00.000Z') },
        ],
      },
      {
        id: 'pulse-hidden',
        title: 'Below threshold',
        minimumResponses: 2,
        responses: [{ score: 1, createdAt: new Date('2026-09-12T10:00:00.000Z') }],
      },
    ]);
    prisma.performanceReview.findMany.mockResolvedValue([
      { completedAt: new Date('2026-09-13T00:00:00.000Z'), rating: 4 },
      { completedAt: new Date('2026-09-13T00:00:00.000Z'), rating: null },
    ]);

    const result = await new InsightsService(prisma as never).summary(baseAuth as never, {
      from: '2026-09-01',
      to: '2026-09-30',
    });

    expect(result.range).toEqual({ from: '2026-09-01', to: '2026-09-30', days: 30 });
    expect(result.departments).toEqual([{ id: 'department-a', name: 'Engineering', count: 1 }]);
    expect(result.teams).toEqual([{ id: 'team-a', name: 'Platform', departmentId: 'department-a', count: 1 }]);
    expect(result.trends.attendance).toEqual([{ date: '2026-09-10', records: 2, completed: 1 }]);
    expect(result.trends.leave).toEqual([{ date: '2026-09-11', requests: 2, approvedDays: 2, pendingDays: 1 }]);
    expect(result.trends.engagement).toEqual([
      { pulseId: 'pulse-a', title: 'Pulse', date: '2026-09-12', responseCount: 2, averageScore: 3 },
    ]);
    expect(result.trends.performance).toEqual([
      { date: '2026-09-13', completedReviews: 2, ratedReviews: 1, averageRating: 4 },
    ]);
  });

  it('counts leave of absence as active and excludes inactive records from current distributions', async () => {
    const prisma = prismaMock();
    prisma.employee.findMany.mockResolvedValue([
      { id: 'active', status: 'ACTIVE', departmentId: 'department-a', teamId: 'team-a' },
      { id: 'leave', status: 'LEAVE_OF_ABSENCE', departmentId: 'department-a', teamId: 'team-a' },
      { id: 'preboarding', status: 'PREBOARDING', departmentId: 'department-a', teamId: 'team-a' },
      { id: 'former', status: 'OFFBOARDED', departmentId: 'department-a', teamId: 'team-a' },
    ]);
    prisma.department.findMany.mockResolvedValue([{ id: 'department-a', name: 'Engineering' }]);
    prisma.team.findMany.mockResolvedValue([{ id: 'team-a', name: 'Platform', departmentId: 'department-a' }]);

    const result = await new InsightsService(prisma as never).summary(baseAuth as never, {
      from: '2026-09-01',
      to: '2026-09-30',
    });

    expect(result.metrics).toMatchObject({ headcount: 4, active: 2 });
    expect(result.departments).toEqual([{ id: 'department-a', name: 'Engineering', count: 2 }]);
    expect(result.teams).toEqual([{ id: 'team-a', name: 'Platform', departmentId: 'department-a', count: 2 }]);
  });

  it('derives current goal-state counts and unfinished average from progress and due dates', async () => {
    const prisma = prismaMock();
    prisma.performanceGoal.findMany.mockResolvedValue([
      { progress: 0, status: 'NOT_STARTED', targetDate: new Date('2999-01-01T00:00:00.000Z') },
      { progress: 40, status: 'IN_PROGRESS', targetDate: new Date('2999-01-01T00:00:00.000Z') },
      { progress: 70, status: 'IN_PROGRESS', targetDate: new Date('2020-01-01T00:00:00.000Z') },
      { progress: 100, status: 'COMPLETED', targetDate: new Date('2020-01-01T00:00:00.000Z') },
    ]);

    const result = await new InsightsService(prisma as never).summary(baseAuth as never, {
      from: '2026-09-01',
      to: '2026-09-30',
    });

    expect(result.metrics).toMatchObject({
      activeGoals: 3,
      goalsNotStarted: 1,
      goalsInProgress: 1,
      goalsAtRisk: 1,
      goalsCompleted: 1,
      averageGoalProgress: 37,
    });
  });

  it('counts distinct active candidates without selecting candidate PII', async () => {
    const prisma = prismaMock();
    prisma.jobApplication.findMany.mockResolvedValue([{ candidateId: 'candidate-a' }, { candidateId: 'candidate-b' }]);

    const result = await new InsightsService(prisma as never).summary(baseAuth as never, {
      from: '2026-09-01',
      to: '2026-09-30',
    });

    expect(result.metrics.activeCandidates).toBe(2);
    expect(prisma.jobApplication.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ jobOpening: { status: 'OPEN' } }),
        select: { candidateId: true },
        distinct: ['candidateId'],
      }),
    );
  });

  it('does not query payroll metrics for an organization executive', async () => {
    const prisma = prismaMock();
    const result = await new InsightsService(prisma as never).summary(
      {
        ...baseAuth,
        roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
      } as never,
      { from: '2026-09-01', to: '2026-09-30' },
    );

    expect(prisma.payrollItem.aggregate).not.toHaveBeenCalled();
    expect(result.metrics).toMatchObject({ payrollNet: 0, payrollRecords: 0 });
  });

  it('uses the organization timezone for the default analytics work date', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-24T20:30:00.000Z'));
    const prisma = prismaMock();
    prisma.organization.findUnique.mockResolvedValue({ timezone: 'Asia/Kolkata' });
    try {
      const result = await new InsightsService(prisma as never).summary(baseAuth as never);
      expect(result.range).toEqual({ from: '2026-09-26', to: '2026-10-25', days: 30 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('uses organization-local boundaries and date labels for timestamp-backed trends', async () => {
    const prisma = prismaMock();
    prisma.organization.findUnique.mockResolvedValue({ timezone: 'Asia/Kolkata' });
    const localMorning = new Date('2026-10-24T20:00:00.000Z');
    prisma.engagementPulse.findMany.mockResolvedValue([
      {
        id: 'pulse-a',
        title: 'Local pulse',
        minimumResponses: 1,
        responses: [{ score: 4, createdAt: localMorning }],
      },
    ]);
    prisma.performanceReview.findMany.mockResolvedValue([{ completedAt: localMorning, rating: 5 }]);

    const result = await new InsightsService(prisma as never).summary(baseAuth as never, {
      from: '2026-10-25',
      to: '2026-10-25',
    });

    expect(result.trends.engagement[0]?.date).toBe('2026-10-25');
    expect(result.trends.performance[0]?.date).toBe('2026-10-25');
    expect(prisma.performanceReview.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          completedAt: {
            gte: new Date('2026-10-24T18:30:00.000Z'),
            lte: new Date('2026-10-25T18:29:59.999Z'),
          },
        }),
      }),
    );
  });

  it('rejects invalid or excessive date ranges before querying data', async () => {
    const prisma = prismaMock();
    const service = new InsightsService(prisma as never);
    await expect(service.summary(baseAuth as never, { from: '2026-10-02', to: '2026-10-01' })).rejects.toThrow(
      'date range is invalid',
    );
    await expect(service.summary(baseAuth as never, { from: '2025-01-01', to: '2026-10-01' })).rejects.toThrow(
      'maximum range of 366 days',
    );
    expect(prisma.employee.findMany).not.toHaveBeenCalled();
  });
});
