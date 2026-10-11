import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import {
  employeeScopeWhere,
  hasOrganizationHrAccess,
  requireOrganizationHr,
  resolveOrganizationalAccess,
} from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import { workforceFactData } from '../insights/workforce-history.fact';
import { StorageService } from '../storage/storage.service';
import {
  AdjustAttendanceDto,
  AttendanceNoteDto,
  AttendanceRangeDto,
  CreateDocumentDto,
  CreateLifecyclePlanDto,
  CreateLifecycleTemplateDto,
  UpdateLifecycleTaskDto,
  UpdateLifecycleTemplateDto,
} from './workforce.dto';

@Injectable()
export class WorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private async organizationWorkDate(organizationId: string, instant = new Date()) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    if (!organization) throw new NotFoundException('Organization not found');

    let dateParts: Intl.DateTimeFormatPart[];
    try {
      dateParts = new Intl.DateTimeFormat('en-US', {
        timeZone: organization.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(instant);
    } catch {
      throw new BadRequestException('The organization timezone is not configured correctly');
    }

    const part = (type: Intl.DateTimeFormatPartTypes) =>
      Number(dateParts.find((datePart) => datePart.type === type)?.value);
    return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
  }

  private attendanceForWorkDate(auth: AuthContext, workDate: Date) {
    return this.prisma.attendanceEntry.findUnique({
      where: {
        organizationId_employeeId_workDate: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          workDate,
        },
      },
    });
  }

  private documentEmployeeWhere(auth: AuthContext) {
    return hasOrganizationHrAccess(auth)
      ? { organizationId: auth.organizationId }
      : { organizationId: auth.organizationId, id: auth.employeeId };
  }

  profile(auth: AuthContext) {
    return this.prisma.employee.findFirstOrThrow({
      where: { id: auth.employeeId, organizationId: auth.organizationId },
      include: {
        department: true,
        team: true,
        location: true,
        manager: { select: { id: true, firstName: true, lastName: true, workEmail: true } },
      },
    });
  }

  attendance(auth: AuthContext) {
    return this.prisma.attendanceEntry.findMany({
      where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
      orderBy: { workDate: 'desc' },
      take: 31,
    });
  }
  async attendanceToday(auth: AuthContext) {
    const workDate = await this.organizationWorkDate(auth.organizationId);
    return this.attendanceForWorkDate(auth, workDate);
  }
  async teamAttendance(auth: AuthContext, range: AttendanceRangeDto) {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    const today = await this.organizationWorkDate(auth.organizationId);
    const defaultFrom = new Date(today);
    defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 13);
    const from = range.from ? new Date(`${range.from.slice(0, 10)}T00:00:00.000Z`) : defaultFrom;
    const to = range.to ? new Date(`${range.to.slice(0, 10)}T23:59:59.999Z`) : new Date(today.getTime() + 86_399_999);
    if (to < from) throw new BadRequestException('The attendance end date must follow the start date');
    return this.prisma.attendanceEntry.findMany({
      where: {
        organizationId: auth.organizationId,
        workDate: { gte: from, lte: to },
        employee: access.kind === 'DEPARTMENT' ? employeeScopeWhere(auth, ['EXECUTIVE']) : undefined,
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            firstName: true,
            lastName: true,
            jobTitle: true,
            department: { select: { name: true } },
            location: { select: { name: true } },
          },
        },
      },
      orderBy: [{ workDate: 'desc' }, { checkInAt: 'asc' }],
    });
  }
  async checkIn(auth: AuthContext, input: AttendanceNoteDto) {
    const now = new Date();
    const workDate = await this.organizationWorkDate(auth.organizationId, now);
    if (await this.attendanceForWorkDate(auth, workDate))
      throw new BadRequestException('Attendance has already been started today');
    let entry;
    try {
      entry = await this.prisma.attendanceEntry.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          workDate,
          checkInAt: now,
          note: input.note?.trim() || null,
        },
      });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002')
        throw new BadRequestException('Attendance has already been started today');
      throw error;
    }
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'ATTENDANCE_CHECKED_IN',
        resourceType: 'AttendanceEntry',
        resourceId: entry.id,
      },
    });
    return entry;
  }
  async checkOut(auth: AuthContext, input: AttendanceNoteDto) {
    const now = new Date();
    const workDate = await this.organizationWorkDate(auth.organizationId, now);
    const entry = await this.attendanceForWorkDate(auth, workDate);
    if (!entry) throw new BadRequestException('Check in before checking out');
    if (entry.checkOutAt) throw new BadRequestException('Attendance has already been completed today');
    const updated = await this.prisma.attendanceEntry.update({
      where: { id: entry.id },
      data: { checkOutAt: now, status: 'COMPLETED', note: input.note?.trim() || entry.note },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'ATTENDANCE_CHECKED_OUT',
        resourceType: 'AttendanceEntry',
        resourceId: entry.id,
      },
    });
    return updated;
  }
  async adjustAttendance(auth: AuthContext, id: string, input: AdjustAttendanceDto) {
    requireOrganizationHr(auth);
    const entry = await this.prisma.attendanceEntry.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!entry) throw new NotFoundException('Attendance entry not found');
    const checkInAt = new Date(input.checkInAt);
    const checkOutAt = new Date(input.checkOutAt);
    if (checkOutAt <= checkInAt) throw new BadRequestException('Check-out must be later than check-in');
    const updated = await this.prisma.attendanceEntry.update({
      where: { id },
      data: { checkInAt, checkOutAt, status: 'ADJUSTED', note: input.reason.trim() },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'ATTENDANCE_ADJUSTED',
        resourceType: 'AttendanceEntry',
        resourceId: id,
        reason: input.reason.trim(),
        metadata: { previousCheckInAt: entry.checkInAt, previousCheckOutAt: entry.checkOutAt, checkInAt, checkOutAt },
      },
    });
    return updated;
  }

  async documents(auth: AuthContext) {
    const employeeIds = (
      await this.prisma.employee.findMany({ where: this.documentEmployeeWhere(auth), select: { id: true } })
    ).map((item) => item.id);
    return this.prisma.employeeDocument.findMany({
      where: { organizationId: auth.organizationId, employeeId: { in: employeeIds } },
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
  async createDocument(auth: AuthContext, input: CreateDocumentDto) {
    const employeeId = input.employeeId ?? auth.employeeId;
    if (employeeId !== auth.employeeId && !hasOrganizationHrAccess(auth))
      throw new ForbiddenException('Only HR can add documents to another employee record');
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId: auth.organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const stored = await this.storage.save(
      auth.organizationId,
      employeeId,
      input.contentBase64,
      input.contentType.toLowerCase(),
    );
    let document;
    try {
      document = await this.prisma.employeeDocument.create({
        data: {
          organizationId: auth.organizationId,
          employeeId,
          category: input.category,
          title: input.title.trim(),
          fileName: input.fileName.trim(),
          storageKey: stored.key,
          contentType: input.contentType,
          sizeBytes: stored.sizeBytes,
        },
      });
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'EMPLOYEE_DOCUMENT_ADDED',
        resourceType: 'EmployeeDocument',
        resourceId: document.id,
        metadata: { employeeId, category: input.category },
      },
    });
    return document;
  }
  async deleteDocument(auth: AuthContext, id: string) {
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id, organizationId: auth.organizationId },
    });
    if (!document) throw new NotFoundException('Document not found');
    if (document.employeeId !== auth.employeeId && !hasOrganizationHrAccess(auth))
      throw new ForbiddenException('You cannot delete this document');
    await this.prisma.employeeDocument.delete({ where: { id } });
    await this.storage.remove(document.storageKey);
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'EMPLOYEE_DOCUMENT_DELETED',
        resourceType: 'EmployeeDocument',
        resourceId: id,
      },
    });
    return { deleted: true };
  }

  async documentContent(auth: AuthContext, id: string) {
    const employeeIds = (
      await this.prisma.employee.findMany({ where: this.documentEmployeeWhere(auth), select: { id: true } })
    ).map((item) => item.id);
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id, organizationId: auth.organizationId, employeeId: { in: employeeIds } },
    });
    if (!document) throw new NotFoundException('Document not found');
    return { document, content: await this.storage.read(document.storageKey) };
  }

  async documentDownloadUrl(auth: AuthContext, id: string) {
    const employeeIds = (
      await this.prisma.employee.findMany({ where: this.documentEmployeeWhere(auth), select: { id: true } })
    ).map((item) => item.id);
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id, organizationId: auth.organizationId, employeeId: { in: employeeIds } },
    });
    if (!document) throw new NotFoundException('Document not found');
    return { url: await this.storage.downloadUrl(document.storageKey), expiresInSeconds: 300 };
  }

  lifecyclePlans(auth: AuthContext) {
    return this.prisma.lifecyclePlan.findMany({
      where: { organizationId: auth.organizationId, employee: employeeScopeWhere(auth) },
      include: {
        template: { select: { id: true, name: true } },
        employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true } },
        tasks: {
          include: {
            assignee: { select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } } },
          },
          orderBy: { dueAt: 'asc' },
        },
      },
      orderBy: { targetDate: 'asc' },
    });
  }
  lifecycleTemplates(auth: AuthContext) {
    requireOrganizationHr(auth);
    return this.prisma.lifecycleTemplate.findMany({
      where: { organizationId: auth.organizationId },
      include: { tasks: { orderBy: { sortOrder: 'asc' } }, _count: { select: { plans: true } } },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  }
  async createLifecycleTemplate(auth: AuthContext, input: CreateLifecycleTemplateDto) {
    requireOrganizationHr(auth);
    const code = input.code.trim().toUpperCase();
    if (
      await this.prisma.lifecycleTemplate.findUnique({
        where: { organizationId_code: { organizationId: auth.organizationId, code } },
      })
    )
      throw new BadRequestException('A lifecycle template with this code already exists');
    const template = await this.prisma.lifecycleTemplate.create({
      data: {
        organizationId: auth.organizationId,
        code,
        name: input.name.trim(),
        type: input.type,
        tasks: {
          create: input.tasks.map((task, index) => ({
            organizationId: auth.organizationId,
            title: task.title.trim(),
            description: task.description?.trim() || null,
            offsetDays: task.offsetDays,
            sortOrder: index + 1,
          })),
        },
      },
      include: { tasks: { orderBy: { sortOrder: 'asc' } }, _count: { select: { plans: true } } },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'LIFECYCLE_TEMPLATE_CREATED',
        resourceType: 'LifecycleTemplate',
        resourceId: template.id,
        metadata: { code, type: input.type, tasks: input.tasks.length },
      },
    });
    return template;
  }
  async updateLifecycleTemplate(auth: AuthContext, id: string, input: UpdateLifecycleTemplateDto) {
    requireOrganizationHr(auth);
    const template = await this.prisma.lifecycleTemplate.findFirst({
      where: { id, organizationId: auth.organizationId },
    });
    if (!template) throw new NotFoundException('Lifecycle template not found');
    const updated = await this.prisma.lifecycleTemplate.update({
      where: { id },
      data: { name: input.name?.trim(), active: input.active },
      include: { tasks: { orderBy: { sortOrder: 'asc' } }, _count: { select: { plans: true } } },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'LIFECYCLE_TEMPLATE_UPDATED',
        resourceType: 'LifecycleTemplate',
        resourceId: id,
        metadata: { active: updated.active },
      },
    });
    return updated;
  }
  async deleteLifecycleTemplate(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const template = await this.prisma.lifecycleTemplate.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { _count: { select: { plans: true } } },
    });
    if (!template) throw new NotFoundException('Lifecycle template not found');
    if (template._count.plans)
      throw new BadRequestException('Templates already used by lifecycle plans must be deactivated instead');
    await this.prisma.lifecycleTemplate.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'LIFECYCLE_TEMPLATE_DELETED',
        resourceType: 'LifecycleTemplate',
        resourceId: id,
      },
    });
    return { deleted: true };
  }
  async createLifecyclePlan(auth: AuthContext, input: CreateLifecyclePlanDto) {
    requireOrganizationHr(auth);
    const employee = await this.prisma.employee.findFirst({
      where: { id: input.employeeId, organizationId: auth.organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const targetDate = new Date(input.targetDate);
    const template = input.templateId
      ? await this.prisma.lifecycleTemplate.findFirst({
          where: { id: input.templateId, organizationId: auth.organizationId, type: input.type, active: true },
          include: { tasks: { orderBy: { sortOrder: 'asc' } } },
        })
      : await this.prisma.lifecycleTemplate.findFirst({
          where: { organizationId: auth.organizationId, type: input.type, active: true },
          include: { tasks: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { createdAt: 'asc' },
        });
    if (input.templateId && !template) throw new NotFoundException('Active lifecycle template not found');
    const fallback =
      input.type === 'ONBOARDING'
        ? [
            'Verify identity and employment records',
            'Prepare equipment and workspace',
            'Complete policy acknowledgements',
            'Schedule manager welcome meeting',
          ]
        : [
            'Confirm final working date',
            'Transfer responsibilities and access',
            'Complete exit interview',
            'Recover equipment and close access',
          ];
    const taskDefinitions = template?.tasks.length
      ? template.tasks
      : fallback.map((title, index) => ({ title, description: null, offsetDays: 0, sortOrder: index + 1 }));
    const plan = await this.prisma.lifecyclePlan.create({
      data: {
        organizationId: auth.organizationId,
        employeeId: employee.id,
        templateId: template?.id,
        type: input.type,
        status: 'IN_PROGRESS',
        targetDate,
        tasks: {
          create: taskDefinitions.map((task) => {
            const dueAt = new Date(targetDate);
            dueAt.setUTCDate(dueAt.getUTCDate() + task.offsetDays);
            return {
              organizationId: auth.organizationId,
              title: task.title,
              description: task.description,
              dueAt,
              assigneeUserId: auth.userId,
            };
          }),
        },
      },
      include: { employee: true, template: true, tasks: true },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: `${input.type}_PLAN_CREATED`,
        resourceType: 'LifecyclePlan',
        resourceId: plan.id,
        metadata: { employeeId: employee.id },
      },
    });
    return plan;
  }
  async cancelLifecyclePlan(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const plan = await this.prisma.lifecyclePlan.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!plan) throw new NotFoundException('Lifecycle plan not found');
    if (['COMPLETE', 'CANCELED'].includes(plan.status))
      throw new BadRequestException(`A ${plan.status.toLowerCase()} lifecycle plan cannot be cancelled`);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.lifecyclePlan.update({
        where: { id },
        data: { status: 'CANCELED', completedAt: new Date() },
      });
      await tx.lifecycleTask.updateMany({
        where: { planId: id, status: { not: 'COMPLETE' } },
        data: { status: 'BLOCKED' },
      });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: `${plan.type}_PLAN_CANCELED`,
          resourceType: 'LifecyclePlan',
          resourceId: id,
        },
      });
      return updated;
    });
  }
  async updateLifecycleTask(auth: AuthContext, id: string, input: UpdateLifecycleTaskDto) {
    const task = await this.prisma.lifecycleTask.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { plan: true },
    });
    if (!task) throw new NotFoundException('Lifecycle task not found');
    if (!hasOrganizationHrAccess(auth) && task.assigneeUserId !== auth.userId)
      throw new ForbiddenException('This task is not assigned to you');
    if (task.plan.status === 'CANCELED')
      throw new BadRequestException('Tasks in a cancelled lifecycle plan cannot be changed');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.lifecycleTask.update({
        where: { id },
        data: { status: input.status, completedAt: input.status === 'COMPLETE' ? new Date() : null },
      });
      const remaining = await tx.lifecycleTask.count({ where: { planId: task.planId, status: { not: 'COMPLETE' } } });
      if (remaining === 0) {
        const completedAt = new Date();
        await tx.lifecyclePlan.update({
          where: { id: task.planId },
          data: { status: 'COMPLETE', completedAt },
        });
        const employee = await tx.employee.findFirst({
          where: { id: task.plan.employeeId, organizationId: auth.organizationId },
          include: { department: { select: { name: true } }, team: { select: { name: true } } },
        });
        if (!employee) throw new NotFoundException('Lifecycle employee not found');
        const nextStatus = task.plan.type === 'ONBOARDING' ? ('ACTIVE' as const) : ('OFFBOARDED' as const);
        if (employee.status !== nextStatus) {
          const changed = await tx.employee.update({
            where: { id: employee.id },
            data: { status: nextStatus },
            include: { department: { select: { name: true } }, team: { select: { name: true } } },
          });
          const change = await tx.employeeChange.create({
            data: {
              organizationId: auth.organizationId,
              employeeId: employee.id,
              actorUserId: auth.userId,
              changeType: 'STATUS',
              reason: `${task.plan.type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding'} lifecycle completed`,
              before: { status: employee.status, departmentId: employee.departmentId, teamId: employee.teamId },
              after: { status: changed.status, departmentId: changed.departmentId, teamId: changed.teamId },
              effectiveAt: completedAt,
            },
          });
          await tx.employeeWorkforceFact.create({
            data: workforceFactData({
              employee: changed,
              previous: employee,
              eventType: nextStatus === 'OFFBOARDED' ? 'EMPLOYMENT_END' : 'STATUS_CHANGE',
              effectiveAt: completedAt,
              source: 'LIFECYCLE_COMPLETION',
              sourceKey: `employee-change:${change.id}`,
              recordedByUserId: auth.userId,
            }),
          });
        }
      } else if (task.plan.status !== 'IN_PROGRESS')
        await tx.lifecyclePlan.update({
          where: { id: task.planId },
          data: { status: 'IN_PROGRESS', completedAt: null },
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'LIFECYCLE_TASK_UPDATED',
          resourceType: 'LifecycleTask',
          resourceId: id,
          metadata: { status: input.status },
        },
      });
      return updated;
    });
  }
}
