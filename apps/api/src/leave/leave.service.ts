import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { assertIndependentDecision } from '../auth/independent-decision';
import { PrismaService } from '../prisma/prisma.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CreateHolidayDto,
  CreateLeavePolicyDto,
  CreateLeaveRequestDto,
  DecideLeaveRequestDto,
  UpdateHolidayDto,
  UpdateLeavePolicyDto,
} from './leave.dto';
import { ensureLeaveBalances } from './leave-balances';

export function weekdays(start: Date, end: Date, holidays = new Set<string>()) {
  let count = 0;
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6 && !holidays.has(date.toISOString().slice(0, 10))) count += 1;
  }
  return count;
}

export function weekdaysByYear(start: Date, end: Date, holidays = new Set<string>()) {
  const result = new Map<number, number>();
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6 && !holidays.has(date.toISOString().slice(0, 10)))
      result.set(date.getUTCFullYear(), (result.get(date.getUTCFullYear()) ?? 0) + 1);
  }
  return result;
}

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
  }
  private ensureHr(auth: AuthContext) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
  }

  /** This year's balances only, so screens that list and total them never mix years. */
  async balances(auth: AuthContext) {
    const year = new Date().getUTCFullYear();
    await ensureLeaveBalances(this.prisma, auth.organizationId, auth.employeeId, [year]);
    return this.prisma.leaveBalance.findMany({
      where: { organizationId: auth.organizationId, employeeId: auth.employeeId, year },
      include: { policy: true },
      orderBy: { year: 'desc' },
    });
  }

  policies(auth: AuthContext) {
    return this.prisma.leavePolicy.findMany({
      where: { organizationId: auth.organizationId },
      include: { _count: { select: { balances: true, requests: true } } },
      orderBy: { name: 'asc' },
    });
  }
  async createPolicy(auth: AuthContext, input: CreateLeavePolicyDto) {
    this.ensureHr(auth);
    const code = input.code.trim().toUpperCase();
    if (
      await this.prisma.leavePolicy.findUnique({
        where: { organizationId_code: { organizationId: auth.organizationId, code } },
      })
    )
      throw new ConflictException('That leave policy code is already in use');
    return this.prisma.$transaction(async (tx) => {
      const policy = await tx.leavePolicy.create({
        data: { organizationId: auth.organizationId, code, name: input.name.trim(), annualDays: input.annualDays },
      });
      const employees = await tx.employee.findMany({
        where: { organizationId: auth.organizationId, status: { not: 'OFFBOARDED' } },
        select: { id: true },
      });
      if (employees.length)
        await tx.leaveBalance.createMany({
          data: employees.map((employee) => ({
            organizationId: auth.organizationId,
            employeeId: employee.id,
            policyId: policy.id,
            year: new Date().getUTCFullYear(),
            entitled: input.annualDays,
          })),
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'LEAVE_POLICY_CREATED',
          resourceType: 'LeavePolicy',
          resourceId: policy.id,
          metadata: { code, annualDays: input.annualDays },
        },
      });
      return policy;
    });
  }
  async updatePolicy(auth: AuthContext, id: string, input: UpdateLeavePolicyDto) {
    this.ensureHr(auth);
    const policy = await this.prisma.leavePolicy.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!policy) throw new NotFoundException('Leave policy not found');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.leavePolicy.update({
        where: { id },
        data: { name: input.name?.trim(), annualDays: input.annualDays, active: input.active },
      });
      if (input.annualDays !== undefined)
        await tx.leaveBalance.updateMany({
          where: { organizationId: auth.organizationId, policyId: id, year: { gte: new Date().getUTCFullYear() } },
          data: { entitled: input.annualDays },
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'LEAVE_POLICY_UPDATED',
          resourceType: 'LeavePolicy',
          resourceId: id,
          metadata: { annualDays: input.annualDays, active: input.active },
        },
      });
      return updated;
    });
  }
  async deletePolicy(auth: AuthContext, id: string) {
    this.ensureHr(auth);
    const policy = await this.prisma.leavePolicy.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { balances: true, requests: true } } },
    });
    if (!policy) throw new NotFoundException('Leave policy not found');
    if (policy._count.balances || policy._count.requests)
      throw new BadRequestException('Deactivate this policy instead; it already has employee balances or requests');
    await this.prisma.leavePolicy.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'LEAVE_POLICY_DELETED',
        resourceType: 'LeavePolicy',
        resourceId: id,
      },
    });
    return { deleted: true };
  }
  holidays(auth: AuthContext, year?: string) {
    const parsed = year === undefined ? new Date().getUTCFullYear() : Number(year);
    if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100)
      throw new BadRequestException('Holiday year must be between 2000 and 2100');
    const start = new Date(Date.UTC(parsed, 0, 1));
    const end = new Date(Date.UTC(parsed + 1, 0, 1));
    return this.prisma.holiday.findMany({
      where: { organizationId: auth.organizationId, holidayDate: { gte: start, lt: end } },
      orderBy: { holidayDate: 'asc' },
    });
  }
  async createHoliday(auth: AuthContext, input: CreateHolidayDto) {
    this.ensureHr(auth);
    try {
      const holiday = await this.prisma.holiday.create({
        data: {
          organizationId: auth.organizationId,
          name: input.name.trim(),
          holidayDate: new Date(`${input.holidayDate.slice(0, 10)}T00:00:00.000Z`),
        },
      });
      await this.prisma.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'HOLIDAY_CREATED',
          resourceType: 'Holiday',
          resourceId: holiday.id,
        },
      });
      return holiday;
    } catch {
      throw new ConflictException('A holiday already exists on that date');
    }
  }
  async updateHoliday(auth: AuthContext, id: string, input: UpdateHolidayDto) {
    this.ensureHr(auth);
    if (!(await this.prisma.holiday.findFirst({ where: { id, organizationId: auth.organizationId } })))
      throw new NotFoundException('Holiday not found');
    try {
      const updated = await this.prisma.holiday.update({
        where: { id },
        data: {
          name: input.name?.trim(),
          holidayDate: input.holidayDate ? new Date(`${input.holidayDate.slice(0, 10)}T00:00:00.000Z`) : undefined,
        },
      });
      await this.prisma.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'HOLIDAY_UPDATED',
          resourceType: 'Holiday',
          resourceId: id,
        },
      });
      return updated;
    } catch {
      throw new ConflictException('A holiday already exists on that date');
    }
  }
  async deleteHoliday(auth: AuthContext, id: string) {
    this.ensureHr(auth);
    if (!(await this.prisma.holiday.findFirst({ where: { id, organizationId: auth.organizationId } })))
      throw new NotFoundException('Holiday not found');
    await this.prisma.holiday.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'HOLIDAY_DELETED',
        resourceType: 'Holiday',
        resourceId: id,
      },
    });
    return { deleted: true };
  }

  list(auth: AuthContext, scope?: string) {
    const hr = auth.roles.some((entry) => entry.role === 'HR');
    const department = auth.roles.find(
      (entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT',
    )?.departmentId;
    // Executives see their own requests here; department leave reaches them only as aggregates.
    const where =
      scope !== 'mine' && hr
        ? { organizationId: auth.organizationId }
        : { organizationId: auth.organizationId, employeeId: auth.employeeId };
    return this.prisma.leaveRequest.findMany({
      where,
      include: {
        policy: true,
        employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true, managerId: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(auth: AuthContext, input: CreateLeaveRequestDto) {
    const start = new Date(`${input.startDate}T00:00:00.000Z`);
    const end = new Date(`${input.endDate}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start)
      throw new BadRequestException('Select a valid leave period');
    // The working-day calculation walks every date, so the range must be bounded before it runs.
    if (end.getTime() - start.getTime() > 366 * 86_400_000)
      throw new BadRequestException('A leave request cannot span more than one year');
    const holidays = await this.prisma.holiday.findMany({
      where: { organizationId: auth.organizationId, holidayDate: { gte: start, lte: end } },
      select: { holidayDate: true },
    });
    const holidaySet = new Set(holidays.map((item) => item.holidayDate.toISOString().slice(0, 10)));
    const allocations = weekdaysByYear(start, end, holidaySet);
    const days = [...allocations.values()].reduce((sum, value) => sum + value, 0);
    if (days < 1) throw new BadRequestException('The selected period contains no working days');
    return this.prisma.$transaction(
      async (tx) => {
        const overlap = await tx.leaveRequest.findFirst({
          where: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            status: { in: ['PENDING', 'APPROVED'] },
            startDate: { lte: end },
            endDate: { gte: start },
          },
        });
        if (overlap) throw new ConflictException('A pending or approved leave request already overlaps these dates');
        // Leave can be booked into next year before anyone has set it up.
        const thisYear = new Date().getUTCFullYear();
        const openYears = [...allocations.keys()].filter((year) => year === thisYear || year === thisYear + 1);
        await ensureLeaveBalances(tx, auth.organizationId, auth.employeeId, openYears);
        const balances = await tx.leaveBalance.findMany({
          where: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            policyId: input.policyId,
            year: { in: [...allocations.keys()] },
          },
          include: { policy: true },
        });
        if (balances.length !== allocations.size || balances.some((balance) => !balance.policy.active))
          throw new NotFoundException('Active leave balance was not found for every year in this request');
        for (const balance of balances) {
          const requested = allocations.get(balance.year) ?? 0;
          const available = Number(balance.entitled) - Number(balance.used) - Number(balance.pending);
          if (requested > available)
            throw new BadRequestException(`Only ${available} days are available in ${balance.year}`);
        }
        const request = await tx.leaveRequest.create({
          data: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            policyId: input.policyId,
            startDate: start,
            endDate: end,
            days,
            reason: input.reason.trim(),
          },
        });
        for (const balance of balances)
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: { pending: { increment: allocations.get(balance.year) ?? 0 } },
          });
        const employee = await tx.employee.findFirst({
          where: { id: auth.employeeId, organizationId: auth.organizationId },
          select: { managerId: true },
        });
        if (employee?.managerId) {
          const manager = await tx.employee.findFirst({
            where: { id: employee.managerId, organizationId: auth.organizationId },
            select: { userId: true },
          });
          if (manager?.userId)
            await tx.notification.create({
              data: {
                organizationId: auth.organizationId,
                userId: manager.userId,
                title: 'Leave request needs review',
                body: `${auth.displayName} requested ${days} workday${days === 1 ? '' : 's'} of leave.`,
                href: '/workspace/leave',
              },
            });
        }
        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: 'LEAVE_REQUESTED',
            resourceType: 'LeaveRequest',
            resourceId: request.id,
            metadata: { days },
          },
        });
        return request;
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async decide(auth: AuthContext, id: string, input: DecideLeaveRequestDto) {
    const decided = await this.decideInTransaction(auth, id, input);
    // Only IDs and the outcome leave the system; no reason text or personal details.
    this.webhooks?.emit(auth.organizationId, input.decision === 'APPROVED' ? 'leave.approved' : 'leave.rejected', {
      leaveRequestId: id,
      employeeId: decided.employeeId,
      startDate: decided.startDate,
      endDate: decided.endDate,
    });
    return decided;
  }

  private async decideInTransaction(auth: AuthContext, id: string, input: DecideLeaveRequestDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const request = await tx.leaveRequest.findFirst({
          where: { id, organizationId: auth.organizationId },
          include: { employee: true, policy: true },
        });
        if (!request) throw new NotFoundException('Leave request not found');
        if (request.status !== 'PENDING') throw new BadRequestException('Only pending requests can be decided');
        const isManager = request.employee.managerId === auth.employeeId;
        if (!this.isHr(auth) && !isManager)
          throw new ForbiddenException('Only the employee manager or organization HR can decide this request');
        await assertIndependentDecision(tx, auth, request.employeeId, 'Deciding a leave request');
        const holidays = await tx.holiday.findMany({
          where: { organizationId: auth.organizationId, holidayDate: { gte: request.startDate, lte: request.endDate } },
          select: { holidayDate: true },
        });
        const allocations = weekdaysByYear(
          request.startDate,
          request.endDate,
          new Set(holidays.map((item) => item.holidayDate.toISOString().slice(0, 10))),
        );
        const balances = await tx.leaveBalance.findMany({
          where: {
            organizationId: auth.organizationId,
            employeeId: request.employeeId,
            policyId: request.policyId,
            year: { in: [...allocations.keys()] },
          },
        });
        if (balances.length !== allocations.size)
          throw new BadRequestException('Leave balances are incomplete for this request');
        const claimed = await tx.leaveRequest.updateMany({
          where: { id, organizationId: auth.organizationId, status: 'PENDING' },
          data: {
            status: input.decision,
            reviewerUserId: auth.userId,
            decisionNote: input.note.trim() || null,
            decidedAt: new Date(),
          },
        });
        if (claimed.count !== 1) throw new ConflictException('This leave request has already been decided');
        for (const balance of balances) {
          const days = allocations.get(balance.year) ?? 0;
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data:
              input.decision === 'APPROVED'
                ? { pending: { decrement: days }, used: { increment: days } }
                : { pending: { decrement: days } },
          });
        }
        const updated = await tx.leaveRequest.findUniqueOrThrow({ where: { id } });
        const employeeUser = await tx.employee.findFirst({
          where: { id: request.employeeId, organizationId: auth.organizationId },
          select: { userId: true },
        });
        if (employeeUser?.userId)
          await tx.notification.create({
            data: {
              organizationId: auth.organizationId,
              userId: employeeUser.userId,
              title: `Leave request ${input.decision.toLowerCase()}`,
              body: `${auth.displayName} ${input.decision.toLowerCase()} your ${request.policy.name} request.`,
              href: '/workspace/leave',
            },
          });
        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: `LEAVE_${input.decision}`,
            resourceType: 'LeaveRequest',
            resourceId: id,
            reason: input.note.trim() || null,
          },
        });
        return updated;
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async cancel(auth: AuthContext, id: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const request = await tx.leaveRequest.findFirst({
          where: { id, organizationId: auth.organizationId, employeeId: auth.employeeId },
        });
        if (!request) throw new NotFoundException('Leave request not found');
        if (!['PENDING', 'APPROVED'].includes(request.status))
          throw new BadRequestException('Only pending or future approved requests can be cancelled');
        if (request.status === 'APPROVED' && request.startDate <= new Date())
          throw new BadRequestException('Approved leave that has started must be corrected by HR');
        const holidays = await tx.holiday.findMany({
          where: { organizationId: auth.organizationId, holidayDate: { gte: request.startDate, lte: request.endDate } },
          select: { holidayDate: true },
        });
        const allocations = weekdaysByYear(
          request.startDate,
          request.endDate,
          new Set(holidays.map((item) => item.holidayDate.toISOString().slice(0, 10))),
        );
        const balances = await tx.leaveBalance.findMany({
          where: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            policyId: request.policyId,
            year: { in: [...allocations.keys()] },
          },
        });
        if (balances.length !== allocations.size)
          throw new BadRequestException('Leave balances are incomplete for this request');
        const claimed = await tx.leaveRequest.updateMany({
          where: { id, organizationId: auth.organizationId, employeeId: auth.employeeId, status: request.status },
          data: { status: 'CANCELED', decidedAt: new Date(), decisionNote: 'Cancelled by employee' },
        });
        if (claimed.count !== 1) throw new ConflictException('This leave request has already changed');
        for (const balance of balances) {
          const days = allocations.get(balance.year) ?? 0;
          await tx.leaveBalance.update({
            where: { id: balance.id },
            data: request.status === 'APPROVED' ? { used: { decrement: days } } : { pending: { decrement: days } },
          });
        }
        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: 'LEAVE_CANCELED',
            resourceType: 'LeaveRequest',
            resourceId: id,
            metadata: { previousStatus: request.status },
          },
        });
        return tx.leaveRequest.findUniqueOrThrow({ where: { id } });
      },
      { isolationLevel: 'Serializable' },
    );
  }
}
