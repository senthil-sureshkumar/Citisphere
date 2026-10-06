import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrganizationService } from './organization.service';

describe('OrganizationService governance', () => {
  const hrAuth = {
    organizationId: 'org-a',
    userId: 'hr-a',
    roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
  } as never;
  const employeeAuth = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    departmentId: 'dept-a',
    roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
  } as never;
  const departmentExecutiveAuth = {
    organizationId: 'org-a',
    userId: 'exec-a',
    employeeId: 'employee-exec',
    departmentId: 'dept-a',
    roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'dept-a' }],
  } as never;
  const organizationExecutiveAuth = {
    organizationId: 'org-a',
    userId: 'exec-org',
    employeeId: 'employee-org-exec',
    roles: [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }],
  } as never;

  it('requires organization HR access for company changes', async () => {
    const service = new OrganizationService({} as never);
    await expect(
      service.updateSettings(employeeAuth, {
        name: 'Northstar Labs',
        timezone: 'Asia/Kolkata',
        locale: 'en-IN',
        currency: 'INR',
        primaryColor: '#568E68',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('protects departments that still own company records', async () => {
    const department = {
      id: 'dept-a',
      code: 'ENG',
      _count: { employees: 2, teams: 1, jobOpenings: 0, roleAssignments: 0 },
    };
    const service = new OrganizationService({
      department: { findFirst: jest.fn().mockResolvedValue(department) },
    } as never);
    await expect(service.deleteDepartment(hrAuth, 'dept-a')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('limits organization directory queries to a department executive scope', async () => {
    const prisma = {
      department: { findMany: jest.fn().mockResolvedValue([]) },
      team: { findMany: jest.fn().mockResolvedValue([]) },
      location: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new OrganizationService(prisma as never);

    await service.departments(departmentExecutiveAuth);
    await service.teams(departmentExecutiveAuth);
    await service.locations(departmentExecutiveAuth);

    expect(prisma.department.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', id: 'dept-a' } }),
    );
    expect(prisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', departmentId: 'dept-a' } }),
    );
    expect(prisma.location.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-a',
          employees: { some: { organizationId: 'org-a', departmentId: 'dept-a' } },
        },
      }),
    );
  });

  it('keeps organization executives inside their organization without department narrowing', async () => {
    const prisma = { department: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new OrganizationService(prisma as never);

    await service.departments(organizationExecutiveAuth);

    expect(prisma.department.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a' } }),
    );
  });
});
