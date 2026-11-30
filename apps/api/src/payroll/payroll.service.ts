import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePayrollRunDto, EstimatePayrollDto, UpdatePayrollStatusDto } from './payroll.dto';
import { estimateIncomeTax, estimateMonthlyTds } from './statutory';

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
  }
  private isExecutive(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'ORGANIZATION');
  }
  private ensurePrivileged(auth: AuthContext) {
    if (!this.isHr(auth) && !this.isExecutive(auth))
      throw new ForbiddenException('Payroll access requires organization HR or executive permission');
  }

  /** Display names for the people who prepared and approved runs. Names only; never pay or contact details. */
  private async actorNames(organizationId: string, userIds: Array<string | null>) {
    const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
    if (!ids.length) return new Map<string, string>();
    const users = await this.prisma.user.findMany({
      where: { organizationId, id: { in: ids } },
      select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } },
    });
    return new Map(
      users.map((user) => [
        user.id,
        user.employee ? `${user.employee.firstName} ${user.employee.lastName}`.trim() : user.email,
      ]),
    );
  }
  private withActors<T extends { createdByUserId: string; approvedByUserId: string | null }>(
    run: T,
    names: Map<string, string>,
  ) {
    return {
      ...run,
      preparedBy: { name: names.get(run.createdByUserId) ?? 'Unknown user' },
      approvedBy: run.approvedByUserId ? { name: names.get(run.approvedByUserId) ?? 'Unknown user' } : null,
    };
  }

  me(auth: AuthContext) {
    return this.prisma.payrollItem.findMany({
      where: {
        organizationId: auth.organizationId,
        employeeId: auth.employeeId,
        run: { status: { in: ['APPROVED', 'PAID'] } },
      },
      include: { run: true },
      orderBy: { createdAt: 'desc' },
    });
  }
  /**
   * Executives approve runs from totals. Individual pay stays with HR (and each employee's own payslip),
   * so per-employee amounts are not returned to them, even without names.
   */
  async runs(auth: AuthContext) {
    this.ensurePrivileged(auth);
    const runs = await this.prisma.payrollRun.findMany({
      where: { organizationId: auth.organizationId },
      include: {
        _count: { select: { items: true } },
        items: {
          select: {
            basePay: true,
            allowances: true,
            deductions: true,
            hra: true,
            specialAllowance: true,
            bonus: true,
            lossOfPay: true,
            providentFund: true,
            esic: true,
            professionalTax: true,
            tds: true,
            netPay: true,
          },
        },
      },
      orderBy: { payDate: 'desc' },
    });
    const names = await this.actorNames(
      auth.organizationId,
      runs.flatMap((run) => [run.createdByUserId, run.approvedByUserId]),
    );
    return runs.map((raw) => {
      const run = this.withActors(raw, names);
      const totals = {
        gross: run.items.reduce((sum, item) => sum + Number(item.basePay) + Number(item.allowances), 0),
        deductions: run.items.reduce((sum, item) => sum + Number(item.deductions), 0),
        net: run.items.reduce((sum, item) => sum + Number(item.netPay), 0),
      };
      return this.isHr(auth) ? { ...run, totals } : { ...run, items: [], totals };
    });
  }
  async run(auth: AuthContext, id: string) {
    if (!this.isHr(auth)) throw new ForbiddenException('Individual payroll lines require organization HR access');
    const row = await this.prisma.payrollRun.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: {
        items: {
          include: {
            employee: { select: { id: true, employeeNumber: true, firstName: true, lastName: true, jobTitle: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Payroll run not found');
    const names = await this.actorNames(auth.organizationId, [row.createdByUserId, row.approvedByUserId]);
    return this.withActors(row, names);
  }
  /**
   * Shows HR what the server would fill in for one line before a run is created: provident fund, ESIC and the
   * income-tax (TDS) estimate with its working. Nothing is stored. Professional tax is not estimated because it is
   * set by each state or local body, so HR enters it.
   */
  estimate(auth: AuthContext, input: EstimatePayrollDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required to prepare payroll');
    const hra = input.hra ?? 0;
    const specialAllowance = input.specialAllowance ?? 0;
    const bonus = input.bonus ?? 0;
    const lossOfPay = input.lossOfPay ?? 0;
    const grossPay = input.basePay + hra + specialAllowance + bonus;
    const providentFund = Math.round(Math.min(input.basePay, 15_000) * 0.12 * 100) / 100;
    const esic = grossPay <= 21_000 ? Math.round(grossPay * 0.0075 * 100) / 100 : 0;
    const incomeTax = estimateMonthlyTds({ basePay: input.basePay, hra, specialAllowance, bonus, lossOfPay });
    const monthlyDeductions = lossOfPay + providentFund + esic + incomeTax.monthlyTds;
    return {
      grossPay,
      providentFund,
      esic,
      tds: incomeTax.monthlyTds,
      incomeTax,
      estimatedNetPay: Math.max(0, Math.round((grossPay - monthlyDeductions) * 100) / 100),
      notes: [
        'Income tax uses the new regime and assumes this month repeats for twelve months; override it if declarations or earlier months differ.',
        'Professional tax is not estimated: enter the amount your state or local body requires.',
      ],
    };
  }
  async create(auth: AuthContext, input: CreatePayrollRunDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required to prepare payroll');
    if (!input.items.length) throw new BadRequestException('Add at least one employee to the payroll run');
    const ids = [...new Set(input.items.map((item) => item.employeeId))];
    const employees = await this.prisma.employee.findMany({
      where: { organizationId: auth.organizationId, id: { in: ids }, status: 'ACTIVE' },
      select: { id: true },
    });
    if (employees.length !== ids.length) throw new BadRequestException('One or more payroll employees are invalid');
    const run = await this.prisma.payrollRun.create({
      data: {
        organizationId: auth.organizationId,
        periodStart: new Date(input.periodStart),
        periodEnd: new Date(input.periodEnd),
        payDate: new Date(input.payDate),
        currency: input.currency?.trim().toUpperCase() || 'INR',
        createdByUserId: auth.userId,
        items: {
          create: input.items.map((item) => {
            const hra = item.hra ?? 0;
            const specialAllowance = item.specialAllowance ?? item.allowances ?? 0;
            const bonus = item.bonus ?? 0;
            const lossOfPay = item.lossOfPay ?? 0;
            const grossPay = item.basePay + hra + specialAllowance + bonus;
            const providentFund = item.providentFund ?? Math.round(Math.min(item.basePay, 15_000) * 0.12 * 100) / 100;
            const esic = item.esic ?? (grossPay <= 21_000 ? Math.round(grossPay * 0.0075 * 100) / 100 : 0);
            const professionalTax = item.professionalTax ?? 0;
            const tds =
              item.tds ??
              estimateMonthlyTds({ basePay: item.basePay, hra, specialAllowance, bonus, lossOfPay }).monthlyTds;
            const deductions = item.deductions ?? lossOfPay + providentFund + esic + professionalTax + tds;
            return {
              organizationId: auth.organizationId,
              employeeId: item.employeeId,
              basePay: item.basePay,
              allowances: hra + specialAllowance + bonus,
              deductions,
              hra,
              specialAllowance,
              bonus,
              lossOfPay,
              providentFund,
              esic,
              professionalTax,
              tds,
              netPay: Math.max(0, grossPay - deductions),
            };
          }),
        },
      },
      include: { items: true },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'PAYROLL_RUN_CREATED',
        resourceType: 'PayrollRun',
        resourceId: run.id,
        metadata: { employeeCount: input.items.length, payDate: input.payDate },
      },
    });
    return run;
  }
  async updateStatus(auth: AuthContext, id: string, input: UpdatePayrollStatusDto) {
    this.ensurePrivileged(auth);
    const run = await this.prisma.payrollRun.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    const order = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
    const requested = order.indexOf(input.status);
    const current = order.indexOf(run.status);
    // Asking for a step the run has already reached means the caller's view is stale (usually a concurrent
    // request won), so it is a conflict. Only a request that skips ahead is invalid input.
    if (requested <= current)
      throw new ConflictException(`The payroll run is already ${run.status}; reload it before changing it`);
    if (requested !== current + 1)
      throw new BadRequestException(
        `Payroll can only advance from ${run.status} to ${order[order.indexOf(run.status) + 1] ?? 'no further status'}`,
      );
    if (input.status === 'APPROVED' && !this.isExecutive(auth))
      throw new ForbiddenException('An organization executive must approve payroll');
    if (input.status === 'APPROVED' && run.createdByUserId === auth.userId)
      throw new ForbiddenException('Separation of duties: the person who prepared a payroll run cannot approve it');
    if (input.status !== 'APPROVED' && input.status !== 'PAID' && !this.isHr(auth))
      throw new ForbiddenException('Organization HR access is required for payroll preparation');
    // The transition is claimed by a conditional update on the status that was read above. If a concurrent request
    // already moved the run, no row matches and this request fails instead of repeating or overwriting the step
    // (a second approval would otherwise replace the first approver and approval time).
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.payrollRun.updateMany({
        where: { id, organizationId: auth.organizationId, status: run.status },
        data: {
          status: input.status,
          approvedByUserId: input.status === 'APPROVED' ? auth.userId : run.approvedByUserId,
          approvedAt: input.status === 'APPROVED' ? new Date() : run.approvedAt,
          paidAt: input.status === 'PAID' ? new Date() : run.paidAt,
        },
      });
      if (claimed.count === 0) throw new ConflictException('The payroll run was changed by another request; reload it');
      if (input.status === 'READY' || input.status === 'PAID')
        await tx.payrollItem.updateMany({
          where: { payrollRunId: id, organizationId: auth.organizationId },
          data: { status: input.status === 'READY' ? 'VALIDATED' : 'PAID' },
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: `PAYROLL_${input.status}`,
          resourceType: 'PayrollRun',
          resourceId: id,
        },
      });
      return tx.payrollRun.findUniqueOrThrow({ where: { id }, include: { items: true } });
    });
  }
}
