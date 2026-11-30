import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { AuthContext } from '../auth/auth.types';
import { assertHrContinuity } from '../auth/independent-decision';
import {
  employeeScopeWhere,
  hasOrganizationHrAccess,
  requireOrganizationHr,
  resolveOrganizationalAccess,
} from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import { workforceFactData } from '../insights/workforce-history.fact';
import { allowedDocumentTypes, MAX_DOCUMENT_BYTES } from '../storage/file-signatures';
import { StorageService } from '../storage/storage.service';
import { tooLarge } from '../storage/upload-guard';
import { attendanceMetrics, roundCoordinate } from './shifts';
import {
  AdjustAttendanceDto,
  AttendanceNoteDto,
  AttendanceRangeDto,
  CreateLifecyclePlanDto,
  CreateLifecycleTemplateDto,
  UpdateLifecycleTaskDto,
  UpdateLifecycleTemplateDto,
  UpdateProfilePhotoDto,
  UploadDocumentQueryDto,
} from './workforce.dto';

class LengthRequiredException extends HttpException {
  constructor() {
    super('Send the file with a Content-Length header', 411);
  }
}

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

  /** Adds late / early-leave / overtime, derived from the employee's shift in the organization time zone. */
  private async withMetrics<T extends { employeeId: string; checkInAt: Date; checkOutAt: Date | null }>(
    organizationId: string,
    entries: T[],
  ) {
    if (!entries.length)
      return entries.map((entry) => ({ ...entry, metrics: null as ReturnType<typeof attendanceMetrics> }));
    const [organization, employees] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } }),
      this.prisma.employee.findMany({
        where: { organizationId, id: { in: [...new Set(entries.map((entry) => entry.employeeId))] } },
        select: { id: true, shift: { select: { startMinute: true, endMinute: true, graceMinutes: true } } },
      }),
    ]);
    const timeZone = organization?.timezone ?? 'Asia/Kolkata';
    const shifts = new Map(employees.map((employee) => [employee.id, employee.shift]));
    return entries.map((entry) => ({
      ...entry,
      metrics: attendanceMetrics(entry, shifts.get(entry.employeeId) ?? null, timeZone),
    }));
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
        organization: { select: { id: true, name: true } },
        department: true,
        team: true,
        location: true,
        manager: { select: { id: true, firstName: true, lastName: true, workEmail: true } },
        profilePhoto: { select: { id: true, contentType: true, sizeBytes: true, updatedAt: true } },
      },
    });
  }

  async personalActivity(auth: AuthContext) {
    const [attendance, leave, goals, documents, requests, security] = await Promise.all([
      this.prisma.attendanceEntry.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
        select: { id: true, checkInAt: true, checkOutAt: true, status: true },
        orderBy: { checkInAt: 'desc' },
        take: 20,
      }),
      this.prisma.leaveRequest.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
        select: {
          id: true,
          status: true,
          createdAt: true,
          decidedAt: true,
          policy: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.performanceGoal.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
        select: { id: true, title: true, progress: true, status: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      }),
      this.prisma.employeeDocument.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
        select: { id: true, title: true, category: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.serviceRequest.findMany({
        where: { organizationId: auth.organizationId, requesterUserId: auth.userId },
        select: { id: true, subject: true, status: true, createdAt: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      }),
      this.prisma.auditLog.findMany({
        where: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: {
            in: [
              'LOGIN',
              'EMAIL_VERIFIED',
              'PASSWORD_CHANGED',
              'MFA_ENABLED',
              'MFA_DISABLED',
              'EMPLOYEE_DOCUMENT_DELETED',
              'EMPLOYEE_PROFILE_PHOTO_ADDED',
              'EMPLOYEE_PROFILE_PHOTO_REPLACED',
              'EMPLOYEE_PROFILE_PHOTO_DELETED',
            ],
          },
        },
        select: { id: true, action: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const events: Array<{
      id: string;
      type: string;
      title: string;
      description: string;
      status?: string;
      occurredAt: Date;
      href?: string;
    }> = [];
    for (const entry of attendance) {
      events.push({
        id: `attendance-in-${entry.id}`,
        type: 'ATTENDANCE',
        title: 'Checked in',
        description: 'Your attendance entry was recorded.',
        status: entry.status,
        occurredAt: entry.checkInAt,
        href: 'Attendance',
      });
      if (entry.checkOutAt)
        events.push({
          id: `attendance-out-${entry.id}`,
          type: 'ATTENDANCE',
          title: 'Checked out',
          description: 'Your workday was completed.',
          status: entry.status,
          occurredAt: entry.checkOutAt,
          href: 'Attendance',
        });
    }
    for (const request of leave) {
      events.push({
        id: `leave-request-${request.id}`,
        type: 'LEAVE',
        title: `${request.policy.name} requested`,
        description: 'Your leave request was submitted for review.',
        status: request.status,
        occurredAt: request.createdAt,
        href: 'Leave',
      });
      if (request.decidedAt)
        events.push({
          id: `leave-decision-${request.id}`,
          type: 'LEAVE',
          title: `Leave ${request.status.toLowerCase()}`,
          description: `A decision was recorded for your ${request.policy.name} request.`,
          status: request.status,
          occurredAt: request.decidedAt,
          href: 'Leave',
        });
    }
    goals.forEach((goal) =>
      events.push({
        id: `goal-${goal.id}`,
        type: 'GOAL',
        title: goal.title,
        description: `Goal progress is ${goal.progress}%.`,
        status: goal.status,
        occurredAt: goal.updatedAt,
        href: 'Goals & Performance',
      }),
    );
    documents.forEach((document) =>
      events.push({
        id: `document-${document.id}`,
        type: 'DOCUMENT',
        title: document.title,
        description: `${document.category.toLowerCase().replaceAll('_', ' ')} document uploaded.`,
        status: 'ADDED',
        occurredAt: document.createdAt,
        href: 'Payroll & Documents',
      }),
    );
    requests.forEach((request) =>
      events.push({
        id: `service-${request.id}`,
        type: 'REQUEST',
        title: request.subject,
        description: 'Your People Operations request was updated.',
        status: request.status,
        occurredAt: request.updatedAt,
        href: 'Requests & Activity',
      }),
    );
    const securityLabels: Record<string, string> = {
      LOGIN: 'Signed in',
      EMAIL_VERIFIED: 'Email verified',
      PASSWORD_CHANGED: 'Password changed',
      MFA_ENABLED: 'Two-step verification enabled',
      MFA_DISABLED: 'Two-step verification disabled',
      EMPLOYEE_DOCUMENT_DELETED: 'Document deleted',
      EMPLOYEE_PROFILE_PHOTO_ADDED: 'Profile photo added',
      EMPLOYEE_PROFILE_PHOTO_REPLACED: 'Profile photo replaced',
      EMPLOYEE_PROFILE_PHOTO_DELETED: 'Profile photo deleted',
    };
    security.forEach((entry) =>
      events.push({
        id: `account-${entry.id}`,
        type: 'ACCOUNT',
        title: securityLabels[entry.action] ?? 'Account activity',
        description: 'A security or personal-record action was completed on your account.',
        status: 'COMPLETED',
        occurredAt: entry.createdAt,
        href: entry.action.startsWith('EMPLOYEE_DOCUMENT') ? 'Payroll & Documents' : 'My Profile',
      }),
    );
    return events.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime()).slice(0, 60);
  }

  private ensureProfilePhotoAccess(auth: AuthContext, employeeId: string) {
    if (employeeId !== auth.employeeId && !hasOrganizationHrAccess(auth))
      throw new ForbiddenException('Profile photos are limited to the employee and organization HR');
  }

  async profilePhotoContent(auth: AuthContext, employeeId = auth.employeeId) {
    this.ensureProfilePhotoAccess(auth, employeeId);
    const photo = await this.prisma.employeeProfilePhoto.findFirst({
      where: { organizationId: auth.organizationId, employeeId },
    });
    if (!photo) throw new NotFoundException('Profile photo not found');
    return { photo, content: await this.storage.read(photo.storageKey) };
  }

  async updateProfilePhoto(auth: AuthContext, input: UpdateProfilePhotoDto) {
    const content = Buffer.from(input.contentBase64, 'base64');
    if (!content.length || content.length > 5_000_000)
      throw new BadRequestException('Profile photo must contain between 1 byte and 5 MB');
    const employee = await this.prisma.employee.findFirst({
      where: { id: auth.employeeId, organizationId: auth.organizationId },
      select: { id: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const existing = await this.prisma.employeeProfilePhoto.findUnique({ where: { employeeId: auth.employeeId } });
    const stored = await this.storage.save(
      auth.organizationId,
      auth.employeeId,
      input.contentBase64,
      input.contentType.toLowerCase(),
    );
    let photo;
    try {
      photo = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.employeeProfilePhoto.upsert({
          where: { employeeId: auth.employeeId },
          create: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            fileName: input.fileName.trim(),
            storageKey: stored.key,
            contentType: input.contentType.toLowerCase(),
            sizeBytes: stored.sizeBytes,
          },
          update: {
            fileName: input.fileName.trim(),
            storageKey: stored.key,
            contentType: input.contentType.toLowerCase(),
            sizeBytes: stored.sizeBytes,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: existing ? 'EMPLOYEE_PROFILE_PHOTO_REPLACED' : 'EMPLOYEE_PROFILE_PHOTO_ADDED',
            resourceType: 'EmployeeProfilePhoto',
            resourceId: updated.id,
            metadata: { employeeId: auth.employeeId, contentType: updated.contentType, sizeBytes: updated.sizeBytes },
          },
        });
        return updated;
      });
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
    if (existing?.storageKey && existing.storageKey !== stored.key)
      await this.storage.remove(existing.storageKey).catch(() => undefined);
    return {
      id: photo.id,
      contentType: photo.contentType,
      sizeBytes: photo.sizeBytes,
      updatedAt: photo.updatedAt,
    };
  }

  async deleteProfilePhoto(auth: AuthContext) {
    const photo = await this.prisma.employeeProfilePhoto.findFirst({
      where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
    });
    if (!photo) throw new NotFoundException('Profile photo not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.employeeProfilePhoto.delete({ where: { id: photo.id } });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'EMPLOYEE_PROFILE_PHOTO_DELETED',
          resourceType: 'EmployeeProfilePhoto',
          resourceId: photo.id,
          metadata: { employeeId: auth.employeeId },
        },
      });
    });
    await this.storage.remove(photo.storageKey).catch(() => undefined);
    return { deleted: true };
  }

  attendance(auth: AuthContext, range: AttendanceRangeDto = {}) {
    const from = range.from ? new Date(`${range.from.slice(0, 10)}T00:00:00.000Z`) : undefined;
    const to = range.to ? new Date(`${range.to.slice(0, 10)}T23:59:59.999Z`) : undefined;
    if (from && to && to < from) throw new BadRequestException('The attendance end date must follow the start date');
    if (from && to && Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1 > 366)
      throw new BadRequestException('Attendance history supports a maximum range of 366 days');
    return this.prisma.attendanceEntry
      .findMany({
        where: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          ...(from || to ? { workDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
        },
        orderBy: { workDate: 'desc' },
        ...(from || to ? {} : { take: 31 }),
      })
      .then((entries) => this.withMetrics(auth.organizationId, entries));
  }
  async attendanceToday(auth: AuthContext) {
    const workDate = await this.organizationWorkDate(auth.organizationId);
    const entry = await this.attendanceForWorkDate(auth, workDate);
    return entry ? (await this.withMetrics(auth.organizationId, [entry]))[0] : null;
  }
  async teamAttendance(auth: AuthContext, range: AttendanceRangeDto) {
    // Named daily attendance is HR-only; Executives receive scoped aggregates from Workforce Intelligence.
    requireOrganizationHr(auth);
    const today = await this.organizationWorkDate(auth.organizationId);
    const defaultFrom = new Date(today);
    defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 13);
    const from = range.from ? new Date(`${range.from.slice(0, 10)}T00:00:00.000Z`) : defaultFrom;
    const to = range.to ? new Date(`${range.to.slice(0, 10)}T23:59:59.999Z`) : new Date(today.getTime() + 86_399_999);
    if (to < from) throw new BadRequestException('The attendance end date must follow the start date');
    const entries = await this.prisma.attendanceEntry.findMany({
      where: {
        organizationId: auth.organizationId,
        workDate: { gte: from, lte: to },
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
    return this.withMetrics(auth.organizationId, entries);
  }
  async checkIn(auth: AuthContext, input: AttendanceNoteDto) {
    const now = new Date();
    const workDate = await this.organizationWorkDate(auth.organizationId, now);
    if (await this.attendanceForWorkDate(auth, workDate))
      throw new BadRequestException('Attendance has already been started today');
    // Location is optional and employee-initiated: both coordinates or neither, rounded to about 100 m.
    const shared = input.latitude !== undefined && input.longitude !== undefined;
    if ((input.latitude === undefined) !== (input.longitude === undefined))
      throw new BadRequestException('Share both latitude and longitude, or neither');
    let entry;
    try {
      entry = await this.prisma.attendanceEntry.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          workDate,
          checkInAt: now,
          note: input.note?.trim() || null,
          ...(shared
            ? { checkInLatitude: roundCoordinate(input.latitude!), checkInLongitude: roundCoordinate(input.longitude!) }
            : {}),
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

  async documents(auth: AuthContext, selfOnly = false) {
    const employeeIds = (
      await this.prisma.employee.findMany({
        where: selfOnly
          ? { organizationId: auth.organizationId, id: auth.employeeId }
          : this.documentEmployeeWhere(auth),
        select: { id: true },
      })
    ).map((item) => item.id);
    return this.prisma.employeeDocument.findMany({
      where: { organizationId: auth.organizationId, employeeId: { in: employeeIds } },
      include: { employee: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
  /**
   * Streams an uploaded document into storage. Everything that can refuse the request (who the caller is, whose
   * record it is, the declared type and size) is decided from the headers and query before a byte of the body is
   * read, so a caller who may not upload costs the server nothing.
   */
  async uploadDocument(auth: AuthContext, input: UploadDocumentQueryDto, upload: IncomingMessage) {
    const employeeId = input.employeeId ?? auth.employeeId;
    if (employeeId !== auth.employeeId && !hasOrganizationHrAccess(auth))
      throw new ForbiddenException('Only HR can add documents to another employee record');
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId: auth.organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const contentType = (upload.headers['content-type'] ?? '').split(';', 1)[0]!.trim().toLowerCase();
    if (!allowedDocumentTypes.includes(contentType))
      throw new UnsupportedMediaTypeException('This file type is not allowed');
    const declared = upload.headers['content-length'];
    if (declared === undefined) throw new LengthRequiredException();
    const declaredBytes = Number(declared);
    if (!Number.isInteger(declaredBytes) || declaredBytes < 1) throw new BadRequestException('The document is empty');
    if (declaredBytes > MAX_DOCUMENT_BYTES) throw tooLarge(MAX_DOCUMENT_BYTES);

    const stored = await this.storage.saveStream(auth.organizationId, employeeId, upload, contentType, declaredBytes);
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
          contentType,
          sizeBytes: stored.sizeBytes,
          uploadedByUserId: auth.userId,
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
    // HR may delete any document in the organization. An employee may delete only a document they uploaded to
    // their own record: documents HR issued, and documents with no recorded uploader, are not theirs to remove.
    const uploadedByCaller = document.uploadedByUserId !== null && document.uploadedByUserId === auth.userId;
    if (!hasOrganizationHrAccess(auth) && !(document.employeeId === auth.employeeId && uploadedByCaller))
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
      // Lifecycle plans are HR records: others see only their own onboarding and plans holding a task assigned to them.
      where: hasOrganizationHrAccess(auth)
        ? { organizationId: auth.organizationId }
        : {
            organizationId: auth.organizationId,
            OR: [
              { employeeId: auth.employeeId, type: 'ONBOARDING' as const },
              { tasks: { some: { assigneeUserId: auth.userId } } },
            ],
          },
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
    if (task.plan.status === 'COMPLETE') {
      if (task.status === 'COMPLETE' && input.status === 'COMPLETE') {
        const { plan: _plan, ...completedTask } = task;
        return completedTask;
      }
      throw new BadRequestException('Tasks in a completed lifecycle plan cannot be changed');
    }
    // Serializable: two people completing the last two tasks must not both conclude that work remains.
    return this.prisma.$transaction(
      async (tx) => {
        const updated = await tx.lifecycleTask.update({
          where: { id },
          data: { status: input.status, completedAt: input.status === 'COMPLETE' ? new Date() : null },
        });
        const remaining = await tx.lifecycleTask.count({ where: { planId: task.planId, status: { not: 'COMPLETE' } } });
        if (remaining === 0) {
          const completedAt = new Date();
          const organizationWorkDate = await this.organizationWorkDate(auth.organizationId, completedAt);
          if (task.plan.targetDate > organizationWorkDate)
            throw new BadRequestException(
              `Final ${task.plan.type.toLowerCase()} completion is available on the effective date`,
            );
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
          // Completing onboarding only activates a preboarding employee; it must never revive an offboarded one.
          const transitions = task.plan.type === 'OFFBOARDING' || employee.status === 'PREBOARDING';
          if (nextStatus === 'OFFBOARDED' && employee.status !== 'OFFBOARDED' && employee.userId)
            await assertHrContinuity(tx, auth.organizationId, employee.userId);
          if (transitions && employee.status !== nextStatus) {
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
          if (task.plan.type === 'OFFBOARDING' && employee.userId) {
            await tx.user.update({ where: { id: employee.userId }, data: { status: 'SUSPENDED' } });
            const revoked = await tx.session.deleteMany({ where: { userId: employee.userId } });
            const revokedAt = new Date();
            await tx.passwordResetToken.updateMany({
              where: { userId: employee.userId, usedAt: null },
              data: { usedAt: revokedAt },
            });
            await tx.otpChallenge.updateMany({
              where: { userId: employee.userId, usedAt: null },
              data: { usedAt: revokedAt },
            });
            await tx.auditLog.create({
              data: {
                organizationId: auth.organizationId,
                actorUserId: auth.userId,
                action: 'OFFBOARDING_ACCESS_REVOKED',
                resourceType: 'User',
                resourceId: employee.userId,
                metadata: { employeeId: employee.id, lifecyclePlanId: task.planId, sessionsRevoked: revoked.count },
              },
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
      },
      { isolationLevel: 'Serializable' },
    );
  }
}
