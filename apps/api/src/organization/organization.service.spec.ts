import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrganizationService } from './organization.service';

describe('OrganizationService governance', () => {
  const hrAuth = { organizationId: 'org-a', userId: 'hr-a', roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
  const employeeAuth = { organizationId: 'org-a', userId: 'user-a', roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }] } as never;

  it('requires organization HR access for company changes', async () => {
    const service = new OrganizationService({} as never);
    await expect(service.updateSettings(employeeAuth, { name: 'Northstar Labs', timezone: 'Asia/Kolkata', locale: 'en-IN', currency: 'INR', primaryColor: '#568E68' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('protects departments that still own company records', async () => {
    const department = { id: 'dept-a', code: 'ENG', _count: { employees: 2, teams: 1, jobOpenings: 0, roleAssignments: 0 } };
    const service = new OrganizationService({ department: { findFirst: jest.fn().mockResolvedValue(department) } } as never);
    await expect(service.deleteDepartment(hrAuth, 'dept-a')).rejects.toBeInstanceOf(BadRequestException);
  });
});
