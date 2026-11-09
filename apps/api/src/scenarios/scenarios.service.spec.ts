import { ScenariosService } from './scenarios.service';

describe('ScenariosService', () => {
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

  function historyMock() {
    const response = {
      range: { complete: true, coverageFrom: '2026-01-01' },
      points: [{ date: '2026-10-01', headcount: 10, inactive: 1 }],
    };
    return {
      headcount: jest.fn().mockResolvedValue(response),
      headcountForDepartment: jest.fn().mockResolvedValue(response),
    };
  }

  function prismaMock() {
    const workforceScenario = {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'scenario-a',
        ...data,
        createdAt: new Date('2026-10-02T00:00:00.000Z'),
        updatedAt: new Date('2026-10-02T00:00:00.000Z'),
      })),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    };
    const auditLog = { create: jest.fn().mockResolvedValue({}) };
    return {
      department: {
        findFirst: jest.fn().mockResolvedValue({ id: 'department-a', name: 'Engineering' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'department-a', name: 'Engineering' }]),
      },
      jobOpening: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'opening-covered', applications: [{ id: 'application-a' }] },
          { id: 'opening-gap', applications: [] },
        ]),
      },
      workforceInsight: { findMany: jest.fn().mockResolvedValue([{ id: 'insight-a' }]) },
      workforceScenario,
      auditLog,
      $transaction: jest.fn(
        async (
          callback: (transaction: {
            workforceScenario: typeof workforceScenario;
            auditLog: typeof auditLog;
          }) => unknown,
        ) => callback({ workforceScenario, auditLog }),
      ),
    };
  }

  const input = {
    name: 'Engineering growth option',
    description: 'A governed staffing option.',
    baselineFrom: '2026-10-01',
    baselineTo: '2026-10-01',
    assumptions: { addEmployees: 2, removeEmployees: 1, hiringTargetAdjustment: 1 },
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-02T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('denies Employee + SELF before reading scenario records', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    await expect(
      new ScenariosService(prisma as never, history as never).list({
        ...organizationAuth,
        roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
      } as never),
    ).rejects.toThrow('No supported organizational scope is assigned');
    expect(prisma.workforceScenario.findMany).not.toHaveBeenCalled();
  });

  it('creates a versioned department scenario from real history, openings, and insights', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    const result = await new ScenariosService(prisma as never, history as never).create(
      departmentAuth as never,
      input as never,
    );

    expect(history.headcountForDepartment).toHaveBeenCalledWith(departmentAuth, 'department-a', {
      from: '2026-10-01',
      to: '2026-10-01',
    });
    expect(prisma.jobOpening.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-a', status: 'OPEN', departmentId: 'department-a' },
      }),
    );
    expect(result).toMatchObject({
      organizationId: 'org-a',
      departmentId: 'department-a',
      version: 1,
      status: 'DRAFT',
      result: {
        baselineHeadcount: 10,
        scenarioHeadcount: 11,
        workforceTarget: 13,
        baselineWorkforceGap: 3,
        workforceGap: 2,
        scenarioHiringTarget: 3,
        relatedHiringGap: { baseline: 1, scenario: 2, change: 1, relatedInsightIds: ['insight-a'] },
      },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'WORKFORCE_SCENARIO_CREATED' }) }),
    );
  });

  it('relates an organization-wide scenario only to organization-level hiring-gap insights', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    await new ScenariosService(prisma as never, history as never).create(
      { ...organizationAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never,
      { ...input, departmentId: undefined } as never,
    );

    expect(prisma.workforceInsight.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: 'org-a', type: 'HIRING_GAP', departmentId: null }),
      }),
    );
  });

  it('rejects cross-department IDs for a department executive', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    await expect(
      new ScenariosService(prisma as never, history as never).create(
        departmentAuth as never,
        {
          ...input,
          departmentId: 'department-b',
        } as never,
      ),
    ).rejects.toThrow('Department not found');
    expect(history.headcountForDepartment).not.toHaveBeenCalled();
  });

  it.each([
    ['organization executive', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }]],
    ['HR', [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }]],
  ])('keeps %s scenario lists inside the authenticated organization', async (_label, roles) => {
    const prisma = prismaMock();
    await new ScenariosService(prisma as never, historyMock() as never).list({
      ...organizationAuth,
      organizationId: 'org-b',
      roles,
    } as never);
    expect(prisma.workforceScenario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-b', isLatest: true } }),
    );
  });

  it('creates a new immutable version and supersedes the prior version', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    prisma.workforceScenario.findFirst.mockResolvedValue({
      id: 'scenario-v1',
      organizationId: 'org-a',
      departmentId: 'department-a',
      department: { id: 'department-a', name: 'Engineering' },
      groupId: 'group-a',
      name: 'Original',
      description: null,
      baselineFrom: new Date('2026-10-01T00:00:00.000Z'),
      baselineTo: new Date('2026-10-01T00:00:00.000Z'),
      assumptions: {
        addEmployees: 1,
        removeEmployees: 0,
        departmentHeadcountTarget: 12,
        hiringTargetAdjustment: 0,
      },
      version: 1,
      status: 'DRAFT',
      isLatest: true,
    });

    const result = await new ScenariosService(prisma as never, history as never).update(
      departmentAuth as never,
      'scenario-v1',
      {
        assumptions: { addEmployees: 3, departmentHeadcountTarget: undefined },
        status: 'READY',
      } as never,
    );

    expect(prisma.workforceScenario.updateMany).toHaveBeenCalledWith({
      where: { id: 'scenario-v1', organizationId: 'org-a', isLatest: true },
      data: { isLatest: false, status: 'SUPERSEDED' },
    });
    expect(result).toMatchObject({ groupId: 'group-a', version: 2, status: 'READY' });
    expect(result).toMatchObject({
      assumptions: expect.objectContaining({ addEmployees: 3, departmentHeadcountTarget: 12 }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'WORKFORCE_SCENARIO_VERSION_CREATED' }) }),
    );
  });

  it('rejects an uncovered historical baseline instead of inventing data', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    history.headcount.mockResolvedValue({
      range: { complete: false, coverageFrom: '2026-09-01' },
      points: [{ date: '2026-10-01', headcount: 10, inactive: 0 }],
    });
    await expect(
      new ScenariosService(prisma as never, history as never).create(organizationAuth as never, input as never),
    ).rejects.toThrow('reliable history begins 2026-09-01');
    expect(prisma.workforceScenario.create).not.toHaveBeenCalled();
  });

  it('rejects a no-op assumption set', async () => {
    const prisma = prismaMock();
    await expect(
      new ScenariosService(prisma as never, historyMock() as never).create(
        organizationAuth as never,
        {
          ...input,
          assumptions: { addEmployees: 0, removeEmployees: 0, hiringTargetAdjustment: 0 },
        } as never,
      ),
    ).rejects.toThrow('must change the recorded baseline or target');
    expect(prisma.workforceScenario.create).not.toHaveBeenCalled();
  });
});
