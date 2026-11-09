import { WorkforcePlansService } from './workforce-plans.service';

describe('WorkforcePlansService', () => {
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
    const result = {
      range: { complete: true, coverageFrom: '2026-01-01' },
      points: [{ date: '2026-10-01', headcount: 8, inactive: 1 }],
    };
    return {
      headcount: jest.fn().mockResolvedValue(result),
      headcountForDepartment: jest.fn().mockResolvedValue(result),
    };
  }

  function prismaMock() {
    let transitionData: Record<string, unknown> = {};
    const workforcePlan = {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'plan-a', ...data })),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(async () => ({ id: 'plan-a', ...transitionData })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'plan-a', ...data })),
      updateMany: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        transitionData = data;
        return { count: 1 };
      }),
    };
    const auditLog = { create: jest.fn().mockResolvedValue({}), findMany: jest.fn().mockResolvedValue([]) };
    return {
      department: {
        findFirst: jest.fn().mockResolvedValue({ id: 'department-a', name: 'Engineering' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'department-a', name: 'Engineering' }]),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'user-a', email: 'owner@example.test' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      workforceScenario: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      jobOpening: { count: jest.fn().mockResolvedValue(1) },
      workforceInsight: {
        findMany: jest.fn().mockResolvedValue([{ id: 'insight-a', type: 'HIRING_GAP', severity: 'MEDIUM' }]),
      },
      workforcePlan,
      auditLog,
      $transaction: jest.fn(
        async (
          callback: (transaction: { workforcePlan: typeof workforcePlan; auditLog: typeof auditLog }) => unknown,
        ) => callback({ workforcePlan, auditLog }),
      ),
    };
  }

  const directInput = {
    name: 'Engineering workforce plan',
    description: 'Recorded staffing target.',
    planningPeriodStart: '2026-10-01',
    planningPeriodEnd: '2027-03-31',
    baselineDate: '2026-10-01',
    targetHeadcount: 10,
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-02T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('denies Employee + SELF before reading plans', async () => {
    const prisma = prismaMock();
    await expect(
      new WorkforcePlansService(prisma as never, historyMock() as never).list({
        ...organizationAuth,
        roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
      } as never),
    ).rejects.toThrow('No supported organizational scope is assigned');
    expect(prisma.workforcePlan.findMany).not.toHaveBeenCalled();
  });

  it('limits department executive lists to the assigned organization and department', async () => {
    const prisma = prismaMock();
    await new WorkforcePlansService(prisma as never, historyMock() as never).list(departmentAuth as never);
    expect(prisma.workforcePlan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', departmentId: 'department-a' } }),
    );
  });

  it('creates a department plan from effective-dated history and persists the signed gap', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    const plan = await new WorkforcePlansService(prisma as never, history as never).create(
      departmentAuth as never,
      directInput as never,
    );

    expect(history.headcountForDepartment).toHaveBeenCalledWith(departmentAuth, 'department-a', {
      from: '2026-10-01',
      to: '2026-10-01',
    });
    expect(plan).toMatchObject({
      organizationId: 'org-a',
      departmentId: 'department-a',
      currentHeadcount: 8,
      targetHeadcount: 10,
      requiredChange: 2,
      workforceGap: 2,
      status: 'DRAFT',
      approvalState: 'NOT_SUBMITTED',
      departmentAllocation: {
        departmentId: 'department-a',
        departmentName: 'Engineering',
        currentHeadcount: 8,
        targetHeadcount: 10,
        gap: 2,
      },
      baselineSnapshot: expect.objectContaining({
        source: 'WORKFORCE_HISTORY',
        openHiringTarget: 1,
        relatedInsights: [{ id: 'insight-a', type: 'HIRING_GAP', severity: 'MEDIUM' }],
      }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'WORKFORCE_PLAN_CREATED' }) }),
    );
  });

  it('cites only organization-level insights as evidence for an organization-wide plan', async () => {
    const prisma = prismaMock();
    const history = historyMock();
    await new WorkforcePlansService(prisma as never, history as never).create(
      organizationAuth as never,
      directInput as never,
    );

    expect(prisma.workforceInsight.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', status: 'OPEN', departmentId: null } }),
    );
  });

  it('does not allow organization HR to approve or reject submitted plans', async () => {
    const prisma = prismaMock();
    const service = new WorkforcePlansService(prisma as never, historyMock() as never);
    const hrAuth = {
      ...organizationAuth,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    };

    await expect(service.approve(hrAuth as never, 'plan-a', 'Bypass')).rejects.toThrow(
      'No supported organizational scope is assigned',
    );
    await expect(service.reject(hrAuth as never, 'plan-a', 'Bypass')).rejects.toThrow(
      'No supported organizational scope is assigned',
    );
    expect(prisma.workforcePlan.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a competing decision after another request consumes the submitted state', async () => {
    const prisma = prismaMock();
    const service = new WorkforcePlansService(prisma as never, historyMock() as never);
    prisma.workforcePlan.findFirst.mockResolvedValue({
      id: 'plan-a',
      organizationId: 'org-a',
      status: 'SUBMITTED',
      approvalState: 'PENDING',
    });
    prisma.workforcePlan.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.approve(organizationAuth as never, 'plan-a', 'Approve')).rejects.toThrow(
      'Only SUBMITTED plans can move to APPROVED',
    );
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('converts the latest READY scenario using its persisted baseline, target, and department allocation', async () => {
    const prisma = prismaMock();
    prisma.workforceScenario.findFirst.mockResolvedValue({
      id: 'scenario-a',
      departmentId: 'department-a',
      baselineTo: new Date('2026-10-01T00:00:00.000Z'),
      baselineSnapshot: { headcount: 8 },
      name: 'Engineering option',
      version: 2,
      status: 'READY',
      isLatest: true,
      result: {
        baselineHeadcount: 8,
        workforceTarget: 12,
        workforceGap: 4,
        departmentImpact: {
          allocation: 'SCOPED',
          departmentId: 'department-a',
          departmentName: 'Engineering',
          baselineHeadcount: 8,
          target: 12,
          gap: 4,
        },
      },
    });

    const plan = await new WorkforcePlansService(prisma as never, historyMock() as never).create(
      organizationAuth as never,
      {
        name: 'Converted plan',
        selectedScenarioId: 'scenario-a',
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
      } as never,
    );

    expect(plan).toMatchObject({
      selectedScenarioId: 'scenario-a',
      currentHeadcount: 8,
      targetHeadcount: 12,
      requiredChange: 4,
      workforceGap: 4,
      departmentAllocation: expect.objectContaining({ departmentId: 'department-a', target: 12 }),
    });
  });

  it('does not allow a department executive to convert a cross-department scenario ID', async () => {
    const prisma = prismaMock();
    prisma.workforceScenario.findFirst.mockResolvedValue(null);
    await expect(
      new WorkforcePlansService(prisma as never, historyMock() as never).create(
        departmentAuth as never,
        {
          name: 'Bypass plan',
          selectedScenarioId: 'department-b-scenario',
          planningPeriodStart: '2026-10-01',
          planningPeriodEnd: '2027-03-31',
        } as never,
      ),
    ).rejects.toThrow('Scenario not found');
    expect(prisma.workforceScenario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'department-b-scenario', organizationId: 'org-a', departmentId: 'department-a' },
      }),
    );
  });

  it('updates only an editable plan and recalculates the gap while resetting rejection state', async () => {
    const prisma = prismaMock();
    prisma.workforcePlan.findFirst.mockResolvedValue({
      id: 'plan-a',
      organizationId: 'org-a',
      departmentId: 'department-a',
      department: { id: 'department-a', name: 'Engineering' },
      selectedScenarioId: null,
      name: 'Plan',
      description: null,
      planningPeriodStart: new Date('2026-10-01T00:00:00.000Z'),
      planningPeriodEnd: new Date('2027-03-31T00:00:00.000Z'),
      baselineDate: new Date('2026-10-01T00:00:00.000Z'),
      currentHeadcount: 8,
      targetHeadcount: 10,
      workforceGap: 2,
      ownerUserId: 'user-a',
      status: 'REJECTED',
      approvalState: 'REJECTED',
    });

    const plan = await new WorkforcePlansService(prisma as never, historyMock() as never).update(
      departmentAuth as never,
      'plan-a',
      { targetHeadcount: 11 } as never,
    );
    expect(plan).toMatchObject({
      targetHeadcount: 11,
      requiredChange: 3,
      workforceGap: 3,
      status: 'DRAFT',
      approvalState: 'NOT_SUBMITTED',
      decisionReason: null,
    });
  });

  it('supports submit and approve transitions with auditable decision state', async () => {
    const prisma = prismaMock();
    const service = new WorkforcePlansService(prisma as never, historyMock() as never);
    prisma.workforcePlan.findFirst.mockResolvedValueOnce({
      id: 'plan-a',
      organizationId: 'org-a',
      status: 'DRAFT',
      approvalState: 'NOT_SUBMITTED',
    });
    const submitted = await service.submit(organizationAuth as never, 'plan-a');
    expect(submitted).toMatchObject({ status: 'SUBMITTED', approvalState: 'PENDING' });

    prisma.workforcePlan.findFirst.mockResolvedValueOnce({
      id: 'plan-a',
      organizationId: 'org-a',
      status: 'SUBMITTED',
      approvalState: 'PENDING',
    });
    const approved = await service.approve(organizationAuth as never, 'plan-a', 'Validated against scope');
    expect(approved).toMatchObject({
      status: 'APPROVED',
      approvalState: 'APPROVED',
      decisionByUserId: 'user-a',
      decisionReason: 'Validated against scope',
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'WORKFORCE_PLAN_APPROVED' }) }),
    );
    expect(prisma.workforcePlan.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'plan-a', organizationId: 'org-a', status: 'SUBMITTED' },
        data: expect.objectContaining({ status: 'APPROVED', approvalState: 'APPROVED' }),
      }),
    );
  });

  it('supports rejection and rejects invalid workflow transitions', async () => {
    const prisma = prismaMock();
    const service = new WorkforcePlansService(prisma as never, historyMock() as never);
    prisma.workforcePlan.findFirst.mockResolvedValueOnce({
      id: 'plan-a',
      organizationId: 'org-a',
      status: 'SUBMITTED',
      approvalState: 'PENDING',
    });
    const rejected = await service.reject(organizationAuth as never, 'plan-a', 'Target needs revision');
    expect(rejected).toMatchObject({
      status: 'REJECTED',
      approvalState: 'REJECTED',
      decisionReason: 'Target needs revision',
    });

    prisma.workforcePlan.findFirst.mockResolvedValueOnce({
      id: 'plan-a',
      organizationId: 'org-a',
      status: 'APPROVED',
      approvalState: 'APPROVED',
    });
    await expect(service.approve(organizationAuth as never, 'plan-a', 'Duplicate')).rejects.toThrow(
      'Only SUBMITTED plans can move to APPROVED',
    );
  });
});
