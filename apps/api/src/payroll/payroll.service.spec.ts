import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PayrollService } from './payroll.service';

const employeeAuth: AuthContext = {
  sessionId: 's',
  userId: 'u',
  organizationId: 'o',
  organizationSlug: 'org',
  employeeId: 'e',
  departmentId: null,
  displayName: 'Employee',
  email: 'e@example.test',
  roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
};
const hrAuth: AuthContext = { ...employeeAuth, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] };

describe('PayrollService controls', () => {
  it('keeps organization payroll runs outside employee access', async () => {
    const service = new PayrollService({} as never);
    await expect(service.runs(employeeAuth)).rejects.toThrow(ForbiddenException);
  });

  it('rejects skipped payroll states', async () => {
    const prisma = {
      payrollRun: { findFirst: jest.fn().mockResolvedValue({ id: 'run', organizationId: 'o', status: 'DRAFT' }) },
    };
    const service = new PayrollService(prisma as never);
    await expect(service.updateStatus(hrAuth, 'run', { status: 'READY' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('calculates an itemized Indian payroll preview on the server', async () => {
    const create = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'run', items: data.items.create }));
    const prisma = {
      employee: { findMany: jest.fn().mockResolvedValue([{ id: 'e' }]) },
      payrollRun: { create },
      auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit' }) },
    };
    const service = new PayrollService(prisma as never);
    const result = await service.create(hrAuth, {
      periodStart: '2026-09-01',
      periodEnd: '2026-09-30',
      payDate: '2026-09-30',
      items: [
        {
          employeeId: 'e',
          basePay: 15_000,
          hra: 6_000,
          specialAllowance: 3_000,
          bonus: 1_000,
          lossOfPay: 500,
          professionalTax: 200,
          tds: 1_000,
        },
      ],
    });
    expect(result.items[0]).toEqual(
      expect.objectContaining({ allowances: 10_000, providentFund: 1_800, esic: 0, deductions: 3_500, netPay: 21_500 }),
    );
  });
});
