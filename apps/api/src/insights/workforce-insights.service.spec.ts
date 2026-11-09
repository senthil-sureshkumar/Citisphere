import { WorkforceInsightsService } from './workforce-insights.service';

describe('WorkforceInsightsService', () => {
  const organizationAuth = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    departmentId: 'department-a',
    roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
  };

  function historyMock() {
    return {
      headcount: jest.fn().mockResolvedValue({
        range: { complete: true },
        points: [
          { date: '2026-08-04', headcount: 10, inactive: 0 },
          { date: '2026-10-02', headcount: 10, inactive: 0 },
        ],
      }),
      joinsExits: jest.fn().mockResolvedValue({ range: { complete: true }, points: [] }),
    };
  }

  function prismaMock() {
    const workforceInsight = {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([]),
    };
    return {
      organization: { findUnique: jest.fn().mockResolvedValue({ timezone: 'UTC' }) },
      employee: { findMany: jest.fn().mockResolvedValue([{ id: 'employee-a' }]) },
      leaveRequest: { findMany: jest.fn().mockResolvedValue([]) },
      engagementPulse: { findMany: jest.fn().mockResolvedValue([]) },
      performanceReview: { findMany: jest.fn().mockResolvedValue([]) },
      jobOpening: { findMany: jest.fn().mockResolvedValue([]) },
      workforceInsight,
      $transaction: jest.fn(async (callback: (transaction: { workforceInsight: typeof workforceInsight }) => unknown) =>
        callback({ workforceInsight }),
      ),
    };
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-02T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('denies Employee + SELF before reading workforce records', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    await expect(
      new WorkforceInsightsService(prisma as never, history as never).evaluateAndList({
        ...organizationAuth,
        roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
      } as never),
    ).rejects.toThrow('No supported organizational scope is assigned');
    expect(prisma.employee.findMany).not.toHaveBeenCalled();
    expect(history.headcount).not.toHaveBeenCalled();
  });

  it('uses the assigned department in database queries and persists an explainable hiring gap', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    prisma.jobOpening.findMany.mockResolvedValue([{ id: 'opening-a', title: 'Platform Engineer', applications: [] }]);
    const departmentAuth = {
      ...organizationAuth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
    };

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(departmentAuth as never);

    expect(prisma.employee.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-a', departmentId: 'department-a' },
      select: { id: true },
    });
    expect(prisma.jobOpening.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', status: 'OPEN', departmentId: 'department-a' } }),
    );
    expect(prisma.engagementPulse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-a',
          status: 'CLOSED',
          closesAt: { gte: new Date('2026-08-04T00:00:00.000Z'), lte: new Date('2026-10-02T23:59:59.999Z') },
        }),
      }),
    );
    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { fingerprint: 'org-a:department-a:HIRING_GAP' },
        create: expect.objectContaining({
          organizationId: 'org-a',
          departmentId: 'department-a',
          type: 'HIRING_GAP',
          status: 'OPEN',
          explanation: expect.stringContaining('no active candidates'),
          evidence: expect.objectContaining({
            rule: expect.stringContaining('no applications'),
            references: [{ type: 'JobOpening', id: 'opening-a' }],
          }),
        }),
      }),
    );
    expect(prisma.workforceInsight.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', departmentId: 'department-a' } }),
    );
  });

  it.each([
    ['HR', [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }]],
    ['organization executive', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }]],
  ])('keeps %s evaluation inside the authenticated organization', async (_label, roles) => {
    const prisma = prismaMock();
    const history = historyMock();
    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList({
      ...organizationAuth,
      organizationId: 'org-b',
      roles,
    } as never);

    expect(prisma.employee.findMany).toHaveBeenCalledWith({ where: { organizationId: 'org-b' }, select: { id: true } });
    // Organization-wide views list organization-level insights only. Department-level rows are evaluated on their
    // own schedule and would otherwise appear as stale duplicates of the organization condition.
    expect(prisma.workforceInsight.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-b', departmentId: null } }),
    );
  });

  it('persists observed headcount and exit rules with their calculation evidence', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    history.headcount.mockResolvedValue({
      range: { complete: true },
      points: [
        { date: '2026-08-04', headcount: 20, inactive: 0 },
        { date: '2026-10-02', headcount: 16, inactive: 4 },
      ],
    });
    history.joinsExits.mockResolvedValue({
      range: { complete: true },
      points: [
        { date: '2026-08-20', joins: 0, exits: 1 },
        { date: '2026-09-15', joins: 0, exits: 2 },
        { date: '2026-10-01', joins: 0, exits: 1 },
      ],
    });

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(organizationAuth as never);

    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'HEADCOUNT_DECLINE',
          severity: 'HIGH',
          evidence: expect.objectContaining({
            metrics: expect.objectContaining({ startingHeadcount: 20, endingHeadcount: 16, declinePercent: 20 }),
          }),
        }),
      }),
    );
    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'INCREASING_EXITS',
          evidence: expect.objectContaining({ metrics: { previous30DayExits: 1, latest30DayExits: 3 } }),
        }),
      }),
    );
  });

  it('derives leave, engagement, and review insights from stored scoped records', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    prisma.leaveRequest.findMany.mockResolvedValue([
      { id: 'leave-previous', startDate: new Date('2026-08-20T00:00:00.000Z'), days: 2 },
      { id: 'leave-current', startDate: new Date('2026-09-10T00:00:00.000Z'), days: 6 },
    ]);
    prisma.engagementPulse.findMany.mockResolvedValue([
      {
        id: 'pulse-previous',
        title: 'Previous pulse',
        closesAt: new Date('2026-08-15T00:00:00.000Z'),
        minimumResponses: 2,
        responses: [
          { id: 'response-1', score: 4 },
          { id: 'response-2', score: 4 },
        ],
      },
      {
        id: 'pulse-current',
        title: 'Current pulse',
        closesAt: new Date('2026-09-15T00:00:00.000Z'),
        minimumResponses: 2,
        responses: [
          { id: 'response-3', score: 3 },
          { id: 'response-4', score: 3 },
        ],
      },
    ]);
    prisma.performanceReview.findMany.mockResolvedValue([
      { id: 'review-1', status: 'COMPLETE', dueDate: new Date('2026-09-01T00:00:00.000Z') },
      { id: 'review-2', status: 'IN_PROGRESS', dueDate: new Date('2026-09-01T00:00:00.000Z') },
      { id: 'review-3', status: 'NOT_STARTED', dueDate: new Date('2026-09-01T00:00:00.000Z') },
      { id: 'review-4', status: 'NOT_STARTED', dueDate: new Date('2026-09-01T00:00:00.000Z') },
    ]);

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(organizationAuth as never);

    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'HIGH_LEAVE_ACTIVITY',
          evidence: expect.objectContaining({
            metrics: { previous30DayApprovedDays: 2, latest30DayApprovedDays: 6 },
          }),
        }),
      }),
    );
    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'DECLINING_ENGAGEMENT',
          severity: 'HIGH',
          evidence: expect.objectContaining({
            metrics: expect.objectContaining({ previousAverage: 4, latestAverage: 3, decline: 1 }),
          }),
        }),
      }),
    );
    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'LOW_REVIEW_COMPLETION',
          severity: 'HIGH',
          evidence: expect.objectContaining({
            metrics: { reviewsDue: 4, reviewsCompleted: 1, completionPercent: 25 },
          }),
        }),
      }),
    );
  });

  it('resolves open insights in the evaluated scope when their rule no longer matches', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    prisma.workforceInsight.findMany
      .mockResolvedValueOnce([{ id: 'insight-a', fingerprint: 'org-a:organization:HEADCOUNT_DECLINE' }])
      .mockResolvedValueOnce([]);

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(organizationAuth as never);

    expect(prisma.workforceInsight.update).toHaveBeenCalledWith({
      where: { id: 'insight-a' },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date('2026-10-02T12:00:00.000Z'),
        fingerprint: 'org-a:organization:HEADCOUNT_DECLINE:resolved:insight-a',
      },
    });
  });

  it('preserves a resolved episode when the same condition becomes active again', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    prisma.jobOpening.findMany.mockResolvedValue([{ id: 'opening-a', title: 'Platform Engineer', applications: [] }]);
    prisma.workforceInsight.findUnique.mockResolvedValue({ id: 'resolved-a', status: 'RESOLVED' });

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(organizationAuth as never);

    expect(prisma.workforceInsight.update).toHaveBeenCalledWith({
      where: { id: 'resolved-a' },
      data: { fingerprint: 'org-a:organization:HIRING_GAP:resolved:resolved-a' },
    });
    expect(prisma.workforceInsight.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { fingerprint: 'org-a:organization:HIRING_GAP' },
        create: expect.objectContaining({ detectedAt: new Date('2026-10-02T12:00:00.000Z') }),
      }),
    );
  });

  it('uses the organization work date for insight windows', async () => {
    jest.setSystemTime(new Date('2026-10-02T20:00:00.000Z'));
    const prisma = prismaMock();
    const history = historyMock();
    prisma.organization.findUnique.mockResolvedValue({ timezone: 'Asia/Kolkata' });

    await new WorkforceInsightsService(prisma as never, history as never).evaluateAndList(organizationAuth as never);

    expect(history.headcount).toHaveBeenCalledWith(organizationAuth, { from: '2026-08-05', to: '2026-10-03' });
    expect(prisma.performanceReview.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          dueDate: { gte: new Date('2026-07-06T00:00:00.000Z'), lte: new Date('2026-10-03T23:59:59.999Z') },
        }),
      }),
    );
    expect(prisma.engagementPulse.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          closesAt: {
            gte: new Date('2026-08-04T18:30:00.000Z'),
            lte: new Date('2026-10-03T18:29:59.999Z'),
          },
        }),
      }),
    );
  });
});
