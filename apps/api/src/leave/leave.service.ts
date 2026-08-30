import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLeaveRequestDto, DecideLeaveRequestDto } from './leave.dto';

export function weekdays(start: Date, end: Date) {
  let count = 0;
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

@Injectable()
export class LeaveService {
  constructor(private readonly prisma: PrismaService) {}

  balances(auth: AuthContext) {
    return this.prisma.leaveBalance.findMany({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId }, include: { policy: true }, orderBy: { year: 'desc' } });
  }

  list(auth: AuthContext) {
    const hr = auth.roles.some((entry) => entry.role === 'HR');
    const department = auth.roles.find((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT')?.departmentId;
    const where = hr
      ? { organizationId: auth.organizationId }
      : department
        ? { organizationId: auth.organizationId, employee: { departmentId: department } }
        : { organizationId: auth.organizationId, employeeId: auth.employeeId };
    return this.prisma.leaveRequest.findMany({ where, include: { policy: true, employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true, managerId: true } } }, orderBy: { createdAt: 'desc' } });
  }

  async create(auth: AuthContext, input: CreateLeaveRequestDto) {
    const start = new Date(`${input.startDate}T00:00:00.000Z`);
    const end = new Date(`${input.endDate}T00:00:00.000Z`);
    const days = weekdays(start, end);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start || days < 1) throw new BadRequestException('Select a valid leave period containing at least one workday');
    const balance = await this.prisma.leaveBalance.findUnique({
      where: { organizationId_employeeId_policyId_year: { organizationId: auth.organizationId, employeeId: auth.employeeId, policyId: input.policyId, year: start.getUTCFullYear() } },
      include: { policy: true, employee: true },
    });
    if (!balance) throw new NotFoundException('Leave balance not found');
    const available = Number(balance.entitled) - Number(balance.used) - Number(balance.pending);
    if (days > available) throw new BadRequestException(`Only ${available} days are available`);
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.leaveRequest.create({ data: { organizationId: auth.organizationId, employeeId: auth.employeeId, policyId: input.policyId, startDate: start, endDate: end, days, reason: input.reason.trim() } });
      await tx.leaveBalance.update({ where: { id: balance.id }, data: { pending: { increment: days } } });
      if (balance.employee.managerId) {
        const manager = await tx.employee.findUnique({ where: { id: balance.employee.managerId }, select: { userId: true } });
        if (manager?.userId) await tx.notification.create({ data: { organizationId: auth.organizationId, userId: manager.userId, title: 'Leave request needs review', body: `${auth.displayName} requested ${days} workday${days === 1 ? '' : 's'} of leave.`, href: '/workspace/leave' } });
      }
      await tx.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'LEAVE_REQUESTED', resourceType: 'LeaveRequest', resourceId: request.id, metadata: { days } } });
      return request;
    });
  }

  async decide(auth: AuthContext, id: string, input: DecideLeaveRequestDto) {
    const request = await this.prisma.leaveRequest.findFirst({ where: { id, organizationId: auth.organizationId }, include: { employee: true, policy: true } });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== 'PENDING') throw new BadRequestException('Only pending requests can be decided');
    const isHr = auth.roles.some((entry) => entry.role === 'HR');
    const isManager = request.employee.managerId === auth.employeeId;
    if (!isHr && !isManager) throw new ForbiddenException('Only the employee manager or HR can decide this request');
    const days = Number(request.days);
    const employeeUser = await this.prisma.employee.findUnique({ where: { id: request.employeeId }, select: { userId: true } });
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.leaveRequest.update({ where: { id }, data: { status: input.decision, reviewerUserId: auth.userId, decisionNote: input.note.trim() || null, decidedAt: new Date() } });
      const balance = await tx.leaveBalance.findUniqueOrThrow({ where: { organizationId_employeeId_policyId_year: { organizationId: auth.organizationId, employeeId: request.employeeId, policyId: request.policyId, year: request.startDate.getUTCFullYear() } } });
      await tx.leaveBalance.update({ where: { id: balance.id }, data: input.decision === 'APPROVED' ? { pending: { decrement: days }, used: { increment: days } } : { pending: { decrement: days } } });
      if (employeeUser?.userId) await tx.notification.create({ data: { organizationId: auth.organizationId, userId: employeeUser.userId, title: `Leave request ${input.decision.toLowerCase()}`, body: `${auth.displayName} ${input.decision.toLowerCase()} your ${request.policy.name} request.`, href: '/workspace/leave' } });
      await tx.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: `LEAVE_${input.decision}`, resourceType: 'LeaveRequest', resourceId: id, reason: input.note.trim() || null } });
      return updated;
    });
  }
}
