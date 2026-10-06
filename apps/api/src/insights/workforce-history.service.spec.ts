import { WorkforceHistoryService } from './workforce-history.service';

describe('WorkforceHistoryService', () => {
  const organizationAuth = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    departmentId: 'department-a',
    roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
  };
  const departmentAuth = {
    ...organizationAuth,
    roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
  };

  function fact(overrides: Record<string, unknown> = {}) {
    return {
      id: 'fact-a',
      organizationId: 'org-a',
      employeeId: 'employee-a',
      eventType: 'EMPLOYMENT_START',
      status: 'ACTIVE',
      active: true,
      departmentId: 'department-a',
      departmentName: 'Engineering',
      teamId: 'team-a',
      teamName: 'Platform',
      previousStatus: null,
      previousDepartmentId: null,
      previousDepartmentName: null,
      previousTeamId: null,
      previousTeamName: null,
      effectiveAt: new Date('2026-09-01T00:00:00.000Z'),
      source: 'TEST',
      sourceKey: 'test:fact-a',
      recordedByUserId: null,
      createdAt: new Date('2026-09-01T00:00:00.000Z'),
      ...overrides,
    };
  }

  it('denies Employee + SELF before querying history', async () => {
    const prisma = { employeeWorkforceFact: { findMany: jest.fn() } };
    const employee = {
      ...organizationAuth,
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    };
    await expect(
      new WorkforceHistoryService(prisma as never).headcount(employee as never, {
        from: '2026-09-01',
        to: '2026-09-02',
      }),
    ).rejects.toThrow('No supported organizational scope is assigned');
    expect(prisma.employeeWorkforceFact.findMany).not.toHaveBeenCalled();
  });

  it('reconstructs daily headcount from the last effective state', async () => {
    const prisma = {
      employeeWorkforceFact: {
        findMany: jest.fn().mockResolvedValue([
          fact(),
          fact({
            id: 'fact-b',
            eventType: 'EMPLOYMENT_END',
            status: 'OFFBOARDED',
            active: false,
            effectiveAt: new Date('2026-09-03T00:00:00.000Z'),
            sourceKey: 'test:fact-b',
          }),
        ]),
      },
    };
    const result = await new WorkforceHistoryService(prisma as never).headcount(organizationAuth as never, {
      from: '2026-09-01',
      to: '2026-09-03',
    });
    expect(result.points).toEqual([
      { date: '2026-09-01', headcount: 1, inactive: 0 },
      { date: '2026-09-02', headcount: 1, inactive: 0 },
      { date: '2026-09-03', headcount: 0, inactive: 1 },
    ]);
  });

  it('does not invent points before a migration baseline', async () => {
    const prisma = {
      employeeWorkforceFact: {
        findMany: jest
          .fn()
          .mockResolvedValue([fact({ eventType: 'BASELINE', effectiveAt: new Date('2026-09-02T12:00:00.000Z') })]),
      },
    };
    const result = await new WorkforceHistoryService(prisma as never).headcount(organizationAuth as never, {
      from: '2026-09-01',
      to: '2026-09-03',
    });
    expect(result.range).toMatchObject({ coverageFrom: '2026-09-02', from: '2026-09-02', complete: false });
    expect(result.points.map((point) => point.date)).toEqual(['2026-09-02', '2026-09-03']);
  });

  it('enforces department scope in the fact population and returns only scoped movements', async () => {
    const movement = fact({
      eventType: 'ASSIGNMENT_CHANGE',
      departmentId: 'department-a',
      previousDepartmentId: 'department-b',
      teamId: 'team-a',
      previousTeamId: 'team-b',
      effectiveAt: new Date('2026-09-02T00:00:00.000Z'),
    });
    const findMany = jest
      .fn()
      .mockResolvedValueOnce([{ employeeId: 'employee-a' }])
      .mockResolvedValueOnce([movement]);
    const prisma = { employeeWorkforceFact: { findMany } };
    const result = await new WorkforceHistoryService(prisma as never).movements(departmentAuth as never, {
      from: '2026-09-01',
      to: '2026-09-03',
    });
    expect(findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-a',
          OR: [{ departmentId: 'department-a' }, { previousDepartmentId: 'department-a' }],
        }),
      }),
    );
    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: 'org-a', employeeId: { in: ['employee-a'] } }),
      }),
    );
    expect(result.points).toEqual([{ date: '2026-09-02', departmentMoves: 1, teamMoves: 1, inbound: 1, outbound: 0 }]);
  });

  it('counts only recorded employment start and end events', async () => {
    const prisma = {
      employeeWorkforceFact: {
        findMany: jest.fn().mockResolvedValue([
          fact(),
          fact({
            id: 'assignment',
            eventType: 'ASSIGNMENT_CHANGE',
            effectiveAt: new Date('2026-09-02T00:00:00.000Z'),
          }),
          fact({
            id: 'exit',
            eventType: 'EMPLOYMENT_END',
            active: false,
            status: 'OFFBOARDED',
            effectiveAt: new Date('2026-09-03T00:00:00.000Z'),
          }),
        ]),
      },
    };
    const result = await new WorkforceHistoryService(prisma as never).joinsExits(organizationAuth as never, {
      from: '2026-09-01',
      to: '2026-09-03',
    });
    expect(result.points).toEqual([
      { date: '2026-09-01', joins: 1, exits: 0 },
      { date: '2026-09-03', joins: 0, exits: 1 },
    ]);
  });
});
