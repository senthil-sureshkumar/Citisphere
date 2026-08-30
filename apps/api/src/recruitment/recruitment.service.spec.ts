import type { AuthContext } from '../auth/auth.types';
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
});
