import type { AuthContext } from '../auth/auth.types';
import { TalentService } from './talent.service';

const baseAuth: AuthContext = {
  sessionId: 'session',
  userId: 'user',
  organizationId: 'org-a',
  organizationSlug: 'northstar-labs',
  employeeId: 'employee',
  departmentId: null,
  displayName: 'Maya Bennett',
  email: 'maya@northstar.local',
  roles: [],
};

describe('TalentService tenant and executive scope', () => {
  it('allows an organization executive to see organization-wide goals', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TalentService({ performanceGoal: { findMany } } as never);
    await service.goals({ ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', employee: { organizationId: 'org-a' } } }),
    );
  });

  it('refuses to create a review for an employee outside the company', async () => {
    const create = jest.fn();
    const service = new TalentService({
      employee: { findFirst: jest.fn().mockResolvedValue(null) },
      performanceReview: { create },
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(
      service.createReview(hr, { employeeId: 'foreign-employee', cycleName: 'Q4', dueDate: '2026-12-01' }),
    ).rejects.toThrow('Employee not found');
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses to enroll an employee from another company', async () => {
    const upsert = jest.fn();
    const service = new TalentService({
      course: { findFirst: jest.fn().mockResolvedValue({ id: 'course-1' }) },
      employee: { findFirst: jest.fn().mockResolvedValue(null) },
      courseEnrollment: { upsert },
    } as never);
    const hr = { ...baseAuth, roles: [{ role: 'HR' as const, scope: 'ORGANIZATION' as const, departmentId: null }] };
    await expect(service.enroll(hr, { courseId: 'course-1', employeeId: 'foreign-employee' })).rejects.toThrow(
      'Employee not found',
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('prevents a review from skipping self review directly to complete', async () => {
    const update = jest.fn();
    const service = new TalentService({
      performanceReview: {
        findFirst: jest
          .fn()
          .mockResolvedValue({
            id: 'review',
            organizationId: 'org-a',
            employeeId: 'employee',
            status: 'SELF_REVIEW',
            employee: { managerId: 'manager' },
          }),
        update,
      },
    } as never);
    await expect(service.updateReview(baseAuth, 'review', { status: 'COMPLETE', rating: 5 })).rejects.toThrow(
      'cannot move',
    );
    expect(update).not.toHaveBeenCalled();
  });
});
