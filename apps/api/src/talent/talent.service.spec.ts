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
  it('limits an organization executive to their own individual goals', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TalentService({ performanceGoal: { findMany } } as never);
    await service.goals({ ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-a', employee: { organizationId: 'org-a', id: baseAuth.employeeId } },
      }),
    );
  });

  it('uses the authenticated employee identity when a privileged user requests personal goals', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TalentService({ performanceGoal: { findMany } } as never);

    await service.goals({ ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] }, true);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-a',
          employee: { organizationId: 'org-a', id: 'employee' },
        },
      }),
    );
  });

  it('uses the authenticated employee identity when an executive requests personal reviews', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TalentService({ performanceReview: { findMany } } as never);

    await service.reviews(
      { ...baseAuth, roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }] },
      true,
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-a',
          employee: { organizationId: 'org-a', id: 'employee' },
        },
      }),
    );
  });

  it('creates a personal goal for the authenticated employee and audits the action', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'goal-1' });
    const audit = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const service = new TalentService({
      employee: { findFirst: jest.fn().mockResolvedValue({ id: 'employee' }) },
      performanceGoal: { create },
      auditLog: { create: audit },
    } as never);

    await service.createMyGoal(baseAuth, {
      title: 'Complete security training',
      description: 'Finish the assigned security curriculum.',
      successCriteria: 'All course modules completed and assessment passed.',
      targetDate: '2030-12-01',
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-a',
        employeeId: 'employee',
        source: 'PERSONAL',
        status: 'NOT_STARTED',
        progress: 0,
      }),
    });
    expect(audit).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'PERSONAL_GOAL_CREATED', resourceId: 'goal-1' }),
    });
  });

  it('does not create a personal goal without a tenant-bound employee profile', async () => {
    const create = jest.fn();
    const service = new TalentService({
      employee: { findFirst: jest.fn().mockResolvedValue(null) },
      performanceGoal: { create },
    } as never);

    await expect(
      service.createMyGoal(baseAuth, {
        title: 'Personal goal',
        description: 'A valid description',
        successCriteria: 'A measurable outcome',
        targetDate: '2030-12-01',
      }),
    ).rejects.toThrow('Employee profile not found');
    expect(create).not.toHaveBeenCalled();
  });

  it('keeps assigned-goal creation restricted to organization HR', async () => {
    const create = jest.fn();
    const service = new TalentService({ performanceGoal: { create } } as never);

    await expect(
      service.createGoal(baseAuth, {
        employeeId: 'employee',
        title: 'Assigned goal',
        description: 'A manager-owned objective',
        targetDate: '2030-12-01',
      }),
    ).rejects.toThrow('Organization HR access is required');
    expect(create).not.toHaveBeenCalled();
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
        findFirst: jest.fn().mockResolvedValue({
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

  it.each([
    [0, 'NOT_STARTED'],
    [45, 'IN_PROGRESS'],
    [100, 'COMPLETED'],
  ] as const)('keeps goal progress %s consistent with status %s', async (progress, status) => {
    const update = jest.fn().mockResolvedValue({ id: 'goal', progress, status });
    const service = new TalentService({
      performanceGoal: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'goal',
          organizationId: 'org-a',
          employeeId: 'employee',
          progress: 10,
          status: 'IN_PROGRESS',
          targetDate: new Date('2999-12-01T00:00:00.000Z'),
        }),
        update,
      },
      auditLog: { create: jest.fn() },
    } as never);

    await service.updateGoal(baseAuth, 'goal', { progress });

    expect(update).toHaveBeenCalledWith({ where: { id: 'goal' }, data: { progress, status } });
  });

  it('derives an overdue unfinished goal as at risk', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'goal', progress: 45, status: 'AT_RISK' });
    const service = new TalentService({
      performanceGoal: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'goal',
          organizationId: 'org-a',
          employeeId: 'employee',
          status: 'IN_PROGRESS',
          targetDate: new Date('2020-01-01T00:00:00.000Z'),
        }),
        update,
      },
      auditLog: { create: jest.fn() },
    } as never);

    await service.updateGoal(baseAuth, 'goal', { progress: 45 });

    expect(update).toHaveBeenCalledWith({
      where: { id: 'goal' },
      data: { progress: 45, status: 'AT_RISK' },
    });
  });

  it('rejects employee-supplied manager ratings during self review', async () => {
    const update = jest.fn();
    const service = new TalentService({
      performanceReview: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'review',
          organizationId: 'org-a',
          employeeId: 'employee',
          status: 'SELF_REVIEW',
          employee: { managerId: 'manager' },
        }),
        update,
      },
    } as never);

    await expect(
      service.updateReview(baseAuth, 'review', { status: 'MANAGER_REVIEW', summary: 'Self feedback', rating: 5 }),
    ).rejects.toThrow('Employees cannot record a manager rating');
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps privileged personal learning views limited to published courses and own enrollments', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new TalentService({ course: { findMany } } as never);

    await service.courses({ ...baseAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] }, true);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-a',
          OR: [{ status: 'PUBLISHED' }, { enrollments: { some: { employeeId: 'employee' } } }],
        },
        include: { enrollments: { where: { employeeId: 'employee' } } },
      }),
    );
  });

  it('prevents an employee from enrolling in an unpublished course by id', async () => {
    const upsert = jest.fn();
    const service = new TalentService({
      course: { findFirst: jest.fn().mockResolvedValue({ id: 'course-1', status: 'DRAFT' }) },
      employee: { findFirst: jest.fn().mockResolvedValue({ id: 'employee' }) },
      courseEnrollment: { upsert },
    } as never);

    await expect(service.enroll(baseAuth, { courseId: 'course-1' })).rejects.toThrow('Course not found');
    expect(upsert).not.toHaveBeenCalled();
  });
});
