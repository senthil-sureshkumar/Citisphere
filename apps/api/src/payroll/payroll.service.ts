import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePayrollRunDto, UpdatePayrollStatusDto } from './payroll.dto';

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) { return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION'); }
  private isExecutive(auth: AuthContext) { return auth.roles.some((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'ORGANIZATION'); }
  private ensurePrivileged(auth: AuthContext) { if (!this.isHr(auth) && !this.isExecutive(auth)) throw new ForbiddenException('Payroll access requires organization HR or executive permission'); }

  me(auth: AuthContext) {
    return this.prisma.payrollItem.findMany({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, run: { status: { in: ['APPROVED', 'PAID'] } } }, include: { run: true }, orderBy: { createdAt: 'desc' } });
  }
  runs(auth: AuthContext) { this.ensurePrivileged(auth); return this.prisma.payrollRun.findMany({ where: { organizationId: auth.organizationId }, include: { _count: { select: { items: true } }, items: { select: { basePay: true, allowances: true, deductions: true, netPay: true } } }, orderBy: { payDate: 'desc' } }); }
  async run(auth: AuthContext, id: string) { this.ensurePrivileged(auth); const row = await this.prisma.payrollRun.findFirst({ where: { id, organizationId: auth.organizationId }, include: { items: { include: { employee: { select: { id: true, employeeNumber: true, firstName: true, lastName: true, jobTitle: true } } } } } }); if (!row) throw new NotFoundException('Payroll run not found'); return row; }
  async create(auth: AuthContext, input: CreatePayrollRunDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required to prepare payroll');
    if (!input.items.length) throw new BadRequestException('Add at least one employee to the payroll run');
    const ids = [...new Set(input.items.map((item) => item.employeeId))];
    const employees = await this.prisma.employee.findMany({ where: { organizationId: auth.organizationId, id: { in: ids }, status: 'ACTIVE' }, select: { id: true } });
    if (employees.length !== ids.length) throw new BadRequestException('One or more payroll employees are invalid');
    const run = await this.prisma.payrollRun.create({ data: { organizationId: auth.organizationId, periodStart: new Date(input.periodStart), periodEnd: new Date(input.periodEnd), payDate: new Date(input.payDate), currency: input.currency?.trim().toUpperCase() || 'INR', createdByUserId: auth.userId, items: { create: input.items.map((item) => ({ organizationId: auth.organizationId, employeeId: item.employeeId, basePay: item.basePay, allowances: item.allowances, deductions: item.deductions, netPay: Math.max(0, item.basePay + item.allowances - item.deductions) })) } }, include: { items: true } });
    await this.prisma.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'PAYROLL_RUN_CREATED', resourceType: 'PayrollRun', resourceId: run.id, metadata: { employeeCount: input.items.length, payDate: input.payDate } } });
    return run;
  }
  async updateStatus(auth: AuthContext, id: string, input: UpdatePayrollStatusDto) {
    this.ensurePrivileged(auth);
    const run = await this.prisma.payrollRun.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!run) throw new NotFoundException('Payroll run not found');
    const order = ['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID'];
    if (order.indexOf(input.status) !== order.indexOf(run.status) + 1) throw new BadRequestException(`Payroll can only advance from ${run.status} to ${order[order.indexOf(run.status) + 1] ?? 'no further status'}`);
    if (input.status === 'APPROVED' && !this.isExecutive(auth)) throw new ForbiddenException('An organization executive must approve payroll');
    if (input.status !== 'APPROVED' && input.status !== 'PAID' && !this.isHr(auth)) throw new ForbiddenException('Organization HR access is required for payroll preparation');
    const updated = await this.prisma.payrollRun.update({ where: { id }, data: { status: input.status, approvedByUserId: input.status === 'APPROVED' ? auth.userId : run.approvedByUserId, approvedAt: input.status === 'APPROVED' ? new Date() : run.approvedAt, paidAt: input.status === 'PAID' ? new Date() : run.paidAt, items: input.status === 'READY' ? { updateMany: { where: {}, data: { status: 'VALIDATED' } } } : input.status === 'PAID' ? { updateMany: { where: {}, data: { status: 'PAID' } } } : undefined }, include: { items: true } });
    await this.prisma.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: `PAYROLL_${input.status}`, resourceType: 'PayrollRun', resourceId: id } });
    return updated;
  }
}
