import type { AuthContext } from '../auth/auth.types';
import { BadRequestException } from '@nestjs/common';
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

  it('refuses to create an employee before the candidate reaches offer', async () => {
    const transaction = jest.fn();
    const service = new RecruitmentService({
      jobApplication: {
        findFirst: jest
          .fn()
          .mockResolvedValue({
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

  it('prevents skipping directly from applied to offer', async () => {
    const update = jest.fn();
    const service = new RecruitmentService({
      jobApplication: { findFirst: jest.fn().mockResolvedValue({ id: 'application', stage: 'APPLIED' }), update },
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.updateStage(hr, 'application', { stage: 'OFFER' })).rejects.toThrow('cannot move');
    expect(update).not.toHaveBeenCalled();
  });
});
