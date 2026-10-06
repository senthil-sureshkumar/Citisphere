import { ForbiddenException } from '@nestjs/common';
import { BenefitsService } from './benefits.service';

describe('BenefitsService', () => {
  it('limits employee plan enrollment data to the signed-in employee', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new BenefitsService({ benefitPlan: { findMany } } as never);
    await service.list({
      organizationId: 'org-a',
      employeeId: 'employee-a',
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-a', active: true },
        include: expect.objectContaining({
          enrollments: expect.objectContaining({ where: { employeeId: 'employee-a' } }),
        }),
      }),
    );
  });

  it('prevents an employee from enrolling another employee', async () => {
    const service = new BenefitsService({} as never);
    await expect(
      service.enroll(
        {
          organizationId: 'org-a',
          employeeId: 'employee-a',
          roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
        } as never,
        { planId: 'plan-a', employeeId: 'employee-b' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
