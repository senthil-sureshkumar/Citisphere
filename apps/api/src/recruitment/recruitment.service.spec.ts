import type { AuthContext } from '../auth/auth.types';
import { BadRequestException } from '@nestjs/common';
import { RecruitmentService } from './recruitment.service';

const baseAuth: AuthContext = {
  sessionId: 'session', userId: 'user', organizationId: 'org', organizationSlug: 'northstar-labs',
  employeeId: 'employee', departmentId: 'engineering', displayName: 'Aaron Patel', email: 'aaron@northstar.local',
  roles: [],
};

describe('RecruitmentService tenant and role scope', () => {
  it('limits a department executive to their department jobs', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new RecruitmentService({ jobOpening: { findMany } } as never);
    await service.jobs({ ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'engineering' }] });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', departmentId: 'engineering' } }));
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
      jobApplication: { findFirst: jest.fn().mockResolvedValue({ id: 'application', stage: 'INTERVIEW', employeeId: null, candidate: {}, jobOpening: {} }) },
      $transaction: transaction,
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.convertCandidate(hr, 'application', { employeeNumber: 'EMP-9', startDate: '2026-09-15' })).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('prevents skipping directly from applied to offer', async () => {
    const update = jest.fn();
    const service = new RecruitmentService({ jobApplication: { findFirst: jest.fn().mockResolvedValue({ id: 'application', stage: 'APPLIED' }), update } } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.updateStage(hr, 'application', { stage: 'OFFER' })).rejects.toThrow('cannot move');
    expect(update).not.toHaveBeenCalled();
  });
});
