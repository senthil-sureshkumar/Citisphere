import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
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

  it('reports a step the run has already reached as a conflict, not as bad input', async () => {
    const prisma = {
      payrollRun: { findFirst: jest.fn().mockResolvedValue({ id: 'run', organizationId: 'o', status: 'READY' }) },
    };
    const service = new PayrollService(prisma as never);
    await expect(service.updateStatus(hrAuth, 'run', { status: 'READY' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.updateStatus(hrAuth, 'run', { status: 'VALIDATING' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('fails instead of repeating a step when another request already moved the run', async () => {
    const tx = {
      payrollRun: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      auditLog: { create: jest.fn() },
    };
    const prisma = {
      payrollRun: { findFirst: jest.fn().mockResolvedValue({ id: 'run', organizationId: 'o', status: 'DRAFT' }) },
      $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)),
    };
    const service = new PayrollService(prisma as never);
    await expect(service.updateStatus(hrAuth, 'run', { status: 'VALIDATING' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.payrollRun.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'run', organizationId: 'o', status: 'DRAFT' } }),
    );
    expect(tx.auditLog.create).not.toHaveBeenCalled();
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
  it('fills income tax from the new-regime estimate when HR does not enter one, and keeps an entered amount', async () => {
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
        { employeeId: 'e', basePay: 100_000, hra: 20_000, specialAllowance: 30_000 },
        { employeeId: 'e', basePay: 100_000, hra: 20_000, specialAllowance: 30_000, tds: 500 },
      ],
    });
    // 18 lakh a year: taxable 17,25,000 gives 20,000 + 40,000 + 60,000 + 25,000 = 1,45,000, plus 4% cess = 1,50,800.
    expect(Number(result.items[0]!.tds)).toBe(12_566.67);
    expect(Number(result.items[1]!.tds)).toBe(500);
  });

  it('previews deductions for HR only and stores nothing', () => {
    const prisma = {};
    const service = new PayrollService(prisma as never);
    const preview = service.estimate(hrAuth, { basePay: 100_000, hra: 20_000, specialAllowance: 30_000 });
    expect(preview.providentFund).toBe(1_800);
    expect(preview.tds).toBe(preview.incomeTax.monthlyTds);
    expect(preview.estimatedNetPay).toBe(150_000 - 1_800 - preview.tds);
    expect(preview.notes.join(' ')).toMatch(/professional tax/i);
    expect(() => service.estimate(employeeAuth, { basePay: 1 })).toThrow(ForbiddenException);
  });
});
