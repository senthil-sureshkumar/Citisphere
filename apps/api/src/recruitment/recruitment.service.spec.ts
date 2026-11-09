import type { AuthContext } from '../auth/auth.types';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { JobStatus } from '../generated/prisma/enums';
import { RecruitmentService } from './recruitment.service';

const baseAuth: AuthContext = {
  sessionId: 'session',
  userId: 'user',
  organizationId: 'org',
  organizationSlug: 'northstar-labs',
  employeeId: 'employee',
  departmentId: 'engineering',
  displayName: 'Aaron Patel',
  email: 'aaron@northstar.local',
  roles: [],
};

describe('RecruitmentService tenant and role scope', () => {
  it('lists recruitment demand inside a department executive scope', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new RecruitmentService({ recruitmentDemand: { findMany } } as never);
    await service.demands({
      ...baseAuth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'engineering' }],
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org', departmentId: 'engineering' } }),
    );
  });

  it('creates one auditable recruitment demand from an approved positive plan', async () => {
    const demand = {
      id: 'demand',
      organizationId: 'org',
      departmentId: 'engineering',
      workforcePlanId: 'plan',
      requiredHeadcount: 3,
      status: 'OPEN',
    };
    const create = jest.fn().mockResolvedValue(demand);
    const auditCreate = jest.fn().mockResolvedValue({});
    const service = new RecruitmentService({
      workforcePlan: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'plan',
          organizationId: 'org',
          departmentId: 'engineering',
          status: 'APPROVED',
          workforceGap: 3,
          teamAllocation: null,
        }),
      },
      recruitmentDemand: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (callback) =>
        callback({ recruitmentDemand: { create }, auditLog: { create: auditCreate } }),
      ),
    } as never);
    const result = await service.createDemandFromWorkforcePlan(
      { ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] },
      'plan',
    );
    expect(result).toEqual(demand);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org',
          departmentId: 'engineering',
          workforcePlanId: 'plan',
          requiredHeadcount: 3,
          createdByUserId: 'user',
        }),
      }),
    );
    expect(create.mock.calls[0]?.[0].data).not.toHaveProperty('teamAllocation');
    expect(auditCreate).toHaveBeenCalledTimes(2);
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'RECRUITMENT_DEMAND_CREATED' }) }),
    );
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'WORKFORCE_PLAN_RECRUITMENT_LINKED' }) }),
    );
  });

  it('rejects non-approved, non-positive, and duplicate plan demand', async () => {
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    const workforcePlan = { findFirst: jest.fn() };
    const recruitmentDemand = { findUnique: jest.fn() };
    const transaction = jest.fn();
    const service = new RecruitmentService({ workforcePlan, recruitmentDemand, $transaction: transaction } as never);

    workforcePlan.findFirst.mockResolvedValueOnce({ id: 'plan', status: 'SUBMITTED', workforceGap: 3 });
    await expect(service.createDemandFromWorkforcePlan(hr, 'plan')).rejects.toThrow('Only an APPROVED');

    workforcePlan.findFirst.mockResolvedValueOnce({ id: 'plan', status: 'APPROVED', workforceGap: 0 });
    await expect(service.createDemandFromWorkforcePlan(hr, 'plan')).rejects.toThrow('positive workforce gap');

    workforcePlan.findFirst.mockResolvedValueOnce({ id: 'plan', status: 'APPROVED', workforceGap: 3 });
    recruitmentDemand.findUnique.mockResolvedValueOnce({ id: 'existing-demand' });
    await expect(service.createDemandFromWorkforcePlan(hr, 'plan')).rejects.toThrow('already exists');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not allow an executive to create recruitment demand', async () => {
    const findFirst = jest.fn();
    const service = new RecruitmentService({ workforcePlan: { findFirst } } as never);
    await expect(
      service.createDemandFromWorkforcePlan(
        { ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] },
        'plan',
      ),
    ).rejects.toThrow('Organization HR access is required');
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('limits a department executive to their department jobs', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new RecruitmentService({ jobOpening: { findMany } } as never);
    await service.jobs({
      ...baseAuth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'engineering' }],
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org', departmentId: 'engineering' } }),
    );
  });

  it('allows organization HR to see every job within only their tenant', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new RecruitmentService({ jobOpening: { findMany } } as never);
    await service.jobs({ ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org' } }));
  });

  it('allows only organization HR to read candidate applications', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new RecruitmentService({ jobApplication: { findMany } } as never);
    await service.applications({
      ...baseAuth,
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org' } }));

    expect(() =>
      service.applications({
        ...baseAuth,
        roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
      }),
    ).toThrow('Organization HR access is required');
    expect(() =>
      service.applications({
        ...baseAuth,
        roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'engineering' }],
      }),
    ).toThrow('Organization HR access is required');
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('only accepts applications for open jobs', async () => {
    const transaction = jest.fn();
    const service = new RecruitmentService({
      jobOpening: { findFirst: jest.fn().mockResolvedValue({ id: 'job', status: 'DRAFT' }) },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(
      service.createApplication(hr, {
        jobOpeningId: 'job',
        firstName: 'Priya',
        lastName: 'Rao',
        email: 'priya@example.test',
        source: 'Referral',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('checks duplicate applications in the same transaction as candidate changes', async () => {
    const candidateUpsert = jest.fn().mockResolvedValue({ id: 'candidate' });
    const applicationCreate = jest.fn();
    const auditCreate = jest.fn();
    const transaction = jest.fn(async (callback) =>
      callback({
        jobOpening: { findFirst: jest.fn().mockResolvedValue({ id: 'job' }) },
        candidate: { upsert: candidateUpsert },
        jobApplication: { findUnique: jest.fn().mockResolvedValue({ id: 'existing' }), create: applicationCreate },
        auditLog: { create: auditCreate },
      }),
    );
    const service = new RecruitmentService({
      jobOpening: { findFirst: jest.fn().mockResolvedValue({ id: 'job', status: 'OPEN' }) },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(
      service.createApplication(hr, {
        jobOpeningId: 'job',
        firstName: 'Priya',
        lastName: 'Rao',
        email: 'PRIYA@example.test',
        source: 'Referral',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(candidateUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId_email: { organizationId: 'org', email: 'priya@example.test' } },
      }),
    );
    expect(applicationCreate).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('creates one reviewed job opening linked to approved recruitment demand', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'job',
      title: 'Platform Engineer',
      headcount: 3,
      recruitmentDemand: { id: 'demand' },
    });
    const auditCreate = jest.fn().mockResolvedValue({});
    const service = new RecruitmentService({
      recruitmentDemand: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'demand',
          departmentId: 'engineering',
          requiredHeadcount: 3,
          status: 'OPEN',
          workforcePlan: { id: 'plan', status: 'APPROVED' },
          jobOpening: null,
        }),
      },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'engineering' }) },
      $transaction: jest.fn(async (callback) =>
        callback({ jobOpening: { create }, auditLog: { create: auditCreate } }),
      ),
    } as never);

    const result = await service.createJob(
      { ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] },
      {
        recruitmentDemandId: 'demand',
        departmentId: 'engineering',
        headcount: 3,
        title: 'Platform Engineer',
        description: 'Build and operate the platform.',
        location: 'Bengaluru',
        employmentType: 'Full-time',
        status: JobStatus.DRAFT,
      },
    );

    expect(result).toEqual(expect.objectContaining({ id: 'job', recruitmentDemand: { id: 'demand' } }));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: 'org',
          departmentId: 'engineering',
          recruitmentDemandId: 'demand',
          headcount: 3,
          title: 'Platform Engineer',
          createdByUserId: 'user',
        }),
      }),
    );
    expect(auditCreate).toHaveBeenCalledTimes(2);
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'RECRUITMENT_DEMAND_JOB_OPENING_LINKED', resourceId: 'demand' }),
      }),
    );
  });

  it('rejects cross-tenant, mismatched, duplicate, and executive demand handoffs', async () => {
    const transaction = jest.fn();
    const findFirst = jest.fn();
    const service = new RecruitmentService({
      recruitmentDemand: { findFirst },
      department: { findFirst: jest.fn() },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    const input = {
      recruitmentDemandId: 'demand',
      departmentId: 'engineering',
      headcount: 3,
      title: 'Platform Engineer',
      description: 'Build and operate the platform.',
      location: 'Bengaluru',
      employmentType: 'Full-time',
      status: JobStatus.DRAFT,
    };

    findFirst.mockResolvedValueOnce(null);
    await expect(service.createJob(hr, input)).rejects.toThrow('Recruitment demand not found');

    findFirst.mockResolvedValueOnce({
      id: 'demand',
      departmentId: 'engineering',
      requiredHeadcount: 3,
      status: 'OPEN',
      workforcePlan: { id: 'plan', status: 'APPROVED' },
      jobOpening: { id: 'existing-job' },
    });
    await expect(service.createJob(hr, input)).rejects.toThrow('already exists');

    findFirst.mockResolvedValueOnce({
      id: 'demand',
      departmentId: 'engineering',
      requiredHeadcount: 3,
      status: 'OPEN',
      workforcePlan: { id: 'plan', status: 'APPROVED' },
      jobOpening: null,
    });
    await expect(service.createJob(hr, { ...input, headcount: 2 })).rejects.toThrow('headcount must match');

    await expect(
      service.createJob(
        { ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] },
        input,
      ),
    ).rejects.toThrow('Organization HR access is required');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('preserves the approved demand department on a linked job opening', async () => {
    const update = jest.fn();
    const service = new RecruitmentService({
      jobOpening: {
        findFirst: jest.fn().mockResolvedValue({ id: 'job', recruitmentDemandId: 'demand' }),
        update,
      },
      recruitmentDemand: { findFirst: jest.fn().mockResolvedValue({ departmentId: 'engineering' }) },
    } as never);

    await expect(
      service.updateJob({ ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] }, 'job', {
        departmentId: 'finance',
      }),
    ).rejects.toThrow('department must match');
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses to create an employee before the candidate reaches offer', async () => {
    const transaction = jest.fn();
    const service = new RecruitmentService({
      jobApplication: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'application',
          stage: 'INTERVIEW',
          employeeId: null,
          candidate: {},
          jobOpening: {},
        }),
      },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(
      service.convertCandidate(hr, 'application', { employeeNumber: 'EMP-9', startDate: '2026-09-15' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses conversion when the approved opening headcount is already filled', async () => {
    const userCreate = jest.fn();
    const service = new RecruitmentService({
      jobApplication: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'application',
          stage: 'OFFER',
          employeeId: null,
          candidate: { email: 'candidate@example.test' },
          jobOpening: {
            id: 'job',
            title: 'Engineer',
            departmentId: 'engineering',
            status: 'OPEN',
            headcount: 1,
            recruitmentDemandId: 'demand',
          },
        }),
      },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'engineering' }) },
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      employee: { findUnique: jest.fn().mockResolvedValue(null) },
      organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Northstar' }) },
      lifecycleTemplate: { findFirst: jest.fn().mockResolvedValue(null) },
      leavePolicy: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (callback) =>
        callback({
          subscription: { findFirst: jest.fn().mockResolvedValue(null) },
          employee: { count: jest.fn() },
          jobApplication: {
            findFirst: jest.fn().mockResolvedValue({
              stage: 'OFFER',
              employeeId: null,
              jobOpening: { status: 'OPEN' },
            }),
            count: jest.fn().mockResolvedValue(1),
          },
          user: { create: userCreate },
        }),
      ),
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(
      service.convertCandidate(hr, 'application', { employeeNumber: 'EMP-9', startDate: '2026-09-15' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(userCreate).not.toHaveBeenCalled();
  });

  it('preserves the approved opening department during candidate conversion', async () => {
    const transaction = jest.fn();
    const service = new RecruitmentService({
      jobApplication: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'application',
          stage: 'OFFER',
          employeeId: null,
          candidate: { email: 'candidate@example.test' },
          jobOpening: {
            id: 'job',
            departmentId: 'engineering',
            status: 'OPEN',
            headcount: 1,
          },
        }),
      },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(
      service.convertCandidate(hr, 'application', {
        employeeNumber: 'EMP-9',
        startDate: '2026-09-15',
        departmentId: 'finance',
      }),
    ).rejects.toThrow('department must match the approved job opening');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects candidate conversion at the tenant seat limit without creating partial account records', async () => {
    const userCreate = jest.fn();
    const application = {
      id: 'application',
      stage: 'OFFER',
      employeeId: null,
      candidate: { firstName: 'Priya', lastName: 'Rao', email: 'candidate@example.test' },
      jobOpening: {
        id: 'job',
        title: 'Engineer',
        departmentId: 'engineering',
        status: 'OPEN',
        headcount: 2,
        recruitmentDemandId: 'demand',
      },
    };
    const service = new RecruitmentService({
      jobApplication: { findFirst: jest.fn().mockResolvedValue(application) },
      department: { findFirst: jest.fn().mockResolvedValue({ id: 'engineering' }) },
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      employee: { findUnique: jest.fn().mockResolvedValue(null) },
      organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Northstar' }) },
      lifecycleTemplate: { findFirst: jest.fn().mockResolvedValue(null) },
      leavePolicy: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((callback) =>
        callback({
          subscription: { findFirst: jest.fn().mockResolvedValue({ employeeLimit: 25 }) },
          employee: { count: jest.fn().mockResolvedValue(25) },
          jobApplication: {
            findFirst: jest.fn().mockResolvedValue({
              stage: 'OFFER',
              employeeId: null,
              jobOpening: { status: 'OPEN' },
            }),
          },
          user: { create: userCreate },
        }),
      ),
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(
      service.convertCandidate(hr, 'application', { employeeNumber: 'EMP-10', startDate: '2026-10-20' }),
    ).rejects.toThrow('employee plan limit');
    expect(userCreate).not.toHaveBeenCalled();
  });

  it('prevents skipping directly from applied to offer', async () => {
    const updateMany = jest.fn();
    const client = {
      jobApplication: { findFirst: jest.fn().mockResolvedValue({ id: 'application', stage: 'APPLIED' }), updateMany },
    };
    const service = new RecruitmentService({
      $transaction: jest.fn((callback: (tx: typeof client) => unknown) => callback(client)),
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.updateStage(hr, 'application', { stage: 'OFFER' })).rejects.toThrow('cannot move');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('prevents forward stage progression after an opening closes while retaining rejection', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findFirst = jest.fn().mockResolvedValue({
      id: 'application',
      stage: 'SCREENING',
      note: null,
      jobOpening: { status: 'CLOSED' },
    });
    const client = {
      jobApplication: {
        findFirst,
        updateMany,
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'application', stage: 'REJECTED' }),
      },
      auditLog: { create: jest.fn() },
    };
    const service = new RecruitmentService({
      $transaction: jest.fn((callback: (tx: typeof client) => unknown) => callback(client)),
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };

    await expect(service.updateStage(hr, 'application', { stage: 'INTERVIEW' })).rejects.toThrow(
      'Only rejection is available after a job opening closes',
    );
    expect(updateMany).not.toHaveBeenCalled();

    await expect(service.updateStage(hr, 'application', { stage: 'REJECTED' })).resolves.toMatchObject({
      stage: 'REJECTED',
    });
  });

  it('reports a lost serialization conflict at commit as a retryable conflict, not a server error', async () => {
    const commitConflict = Object.assign(new Error('TransactionWriteConflict'), {
      cause: { kind: 'TransactionWriteConflict', originalCode: '40001' },
    });
    const service = new RecruitmentService({ $transaction: jest.fn().mockRejectedValue(commitConflict) } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.updateStage(hr, 'application', { stage: 'OFFER' })).rejects.toBeInstanceOf(ConflictException);
  });
});
