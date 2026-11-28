import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthContext } from '../auth/auth.types';
import { assertHrContinuity } from '../auth/independent-decision';
import type { Prisma } from '../generated/prisma/client';
import {
  departmentScopeWhere,
  employeeScopeWhere,
  hasOrganizationHrAccess,
  requireOrganizationHr,
} from '../auth/organization-scope';
import { isSerializationConflict } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { workforceFactData } from '../insights/workforce-history.fact';
import {
  CreateEmployeeDto,
  CreateInvitationDto,
  UpdateEmployeeContactDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatutoryDto,
  UpdateUserAccessDto,
} from './people.dto';
import { isProductionLike } from '../runtime-environment';

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}
  private async assertEmployeeSeatAvailable(tx: Prisma.TransactionClient, organizationId: string) {
    const subscription = await tx.subscription.findFirst({
      where: { organizationId, status: { in: ['TRIALING', 'ACTIVE'] } },
      orderBy: { createdAt: 'desc' },
      select: { employeeLimit: true },
    });
    if (subscription?.employeeLimit === null || subscription?.employeeLimit === undefined) return;
    const occupiedSeats = await tx.employee.count({
      where: { organizationId, status: { not: 'OFFBOARDED' } },
    });
    if (occupiedSeats >= subscription.employeeLimit)
      throw new ConflictException('The organization has reached its current employee plan limit');
  }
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
  private snapshot(employee: {
    firstName: string;
    lastName: string;
    jobTitle: string;
    departmentId: string | null;
    managerId: string | null;
    locationId: string | null;
    teamId: string | null;
    status: string;
    personalEmail: string | null;
    phone: string | null;
    addressLine: string | null;
    city: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    dateOfBirth?: Date | null;
  }) {
    return {
      firstName: employee.firstName,
      lastName: employee.lastName,
      jobTitle: employee.jobTitle,
      departmentId: employee.departmentId,
      managerId: employee.managerId,
      locationId: employee.locationId,
      teamId: employee.teamId,
      status: employee.status,
      personalEmail: employee.personalEmail,
      phone: employee.phone,
      addressLine: employee.addressLine,
      city: employee.city,
      emergencyContactName: employee.emergencyContactName,
      emergencyContactPhone: employee.emergencyContactPhone,
      dateOfBirth: employee.dateOfBirth ?? null,
    };
  }
  private activationUrl(token: string) {
    return `${(process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0]!.trim()}/activate?token=${token}`;
  }
  private developmentLink(token: string) {
    return isProductionLike() ? undefined : this.activationUrl(token);
  }

  departments(auth: AuthContext) {
    return this.prisma.department.findMany({
      where: departmentScopeWhere(auth),
      orderBy: { name: 'asc' },
    });
  }

  /**
   * The directory is HR's. Executives work from aggregates, so like an Employee they see only their own record here
   * (PRODUCT_ACCESS_MATRIX: People, no access to directory administration).
   */
  private directoryScope(auth: AuthContext) {
    return hasOrganizationHrAccess(auth)
      ? employeeScopeWhere(auth)
      : { organizationId: auth.organizationId, id: auth.employeeId };
  }

  list(auth: AuthContext) {
    return this.prisma.employee.findMany({
      where: this.directoryScope(auth),
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true,
        employeeNumber: true,
        firstName: true,
        lastName: true,
        workEmail: true,
        jobTitle: true,
        status: true,
        joinedAt: true,
        department: { select: { id: true, name: true } },
        location: { select: { id: true, name: true } },
        team: { select: { id: true, name: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async detail(auth: AuthContext, id: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { AND: [this.directoryScope(auth), { id }] },
      include: {
        organization: { select: { id: true, name: true } },
        department: true,
        location: true,
        team: true,
        profilePhoto: { select: { id: true, contentType: true, sizeBytes: true, updatedAt: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
        changes: {
          include: { actor: { select: { email: true, employee: { select: { firstName: true, lastName: true } } } } },
          orderBy: { effectiveAt: 'desc' },
          take: 30,
        },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found or outside your scope');
    if (!hasOrganizationHrAccess(auth) && employee.id !== auth.employeeId)
      return {
        ...employee,
        personalEmail: undefined,
        phone: undefined,
        addressLine: undefined,
        city: undefined,
        emergencyContactName: undefined,
        emergencyContactPhone: undefined,
        dateOfBirth: undefined,
        profilePhoto: undefined,
        panNumber: undefined,
        uanNumber: undefined,
        esicNumber: undefined,
        bankAccountLast4: undefined,
        bankIfsc: undefined,
        taxRegime: undefined,
        // The change history shows what kind of change happened and when; HR's stated reason stays with HR.
        changes: employee.changes.map((change) => ({
          id: change.id,
          changeType: change.changeType,
          effectiveAt: change.effectiveAt,
          createdAt: change.createdAt,
        })),
      };
    return {
      ...employee,
      panNumber: this.mask(employee.panNumber, 4),
      uanNumber: this.mask(employee.uanNumber, 4),
      esicNumber: this.mask(employee.esicNumber, 4),
      bankIfsc: employee.bankIfsc ? `${employee.bankIfsc.slice(0, 4)}•••••••` : null,
    };
  }

  /**
   * Workforce facts are full-state snapshots and the latest by effective date wins, so a change dated before
   * an already-effective fact would be silently overridden by that older snapshot. Reject it, except on the
   * same day, where a date-only input is simply ordered after the facts already recorded that day.
   */
  private async chronologicalEffectiveAt(
    tx: Prisma.TransactionClient,
    organizationId: string,
    employeeId: string,
    requested: Date,
  ) {
    const latest = await tx.employeeWorkforceFact.findFirst({
      where: { organizationId, employeeId, effectiveAt: { lte: new Date() } },
      orderBy: { effectiveAt: 'desc' },
      select: { effectiveAt: true },
    });
    if (!latest || requested >= latest.effectiveAt) return requested;
    if (requested.toISOString().slice(0, 10) === latest.effectiveAt.toISOString().slice(0, 10))
      return new Date(latest.effectiveAt.getTime() + 1);
    throw new BadRequestException(
      `This change cannot take effect before the latest recorded workforce change on ${latest.effectiveAt.toISOString().slice(0, 10)}`,
    );
  }

  async update(auth: AuthContext, id: string, input: UpdateEmployeeDto) {
    requireOrganizationHr(auth);
    const employee = await this.prisma.employee.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { department: { select: { name: true } }, team: { select: { name: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const effectiveAt = new Date(input.effectiveAt);
    if (input.status === 'OFFBOARDED' && effectiveAt > (await this.organizationWorkDate(auth.organizationId)))
      throw new BadRequestException('Offboarding cannot take effect before the organization-local effective date');
    if (input.managerId === id) throw new BadRequestException('An employee cannot be their own manager');
    if (
      input.departmentId &&
      !(await this.prisma.department.findFirst({
        where: { id: input.departmentId, organizationId: auth.organizationId },
      }))
    )
      throw new NotFoundException('Department not found');
    if (
      input.managerId &&
      !(await this.prisma.employee.findFirst({ where: { id: input.managerId, organizationId: auth.organizationId } }))
    )
      throw new NotFoundException('Manager not found');
    if (
      input.locationId &&
      !(await this.prisma.location.findFirst({
        where: { id: input.locationId, organizationId: auth.organizationId, active: true },
      }))
    )
      throw new NotFoundException('Active location not found');
    const departmentId = input.departmentId === undefined ? employee.departmentId : input.departmentId || null;
    if (input.teamId) {
      const team = await this.prisma.team.findFirst({
        where: { id: input.teamId, organizationId: auth.organizationId, active: true },
      });
      if (!team) throw new NotFoundException('Active team not found');
      if (team.departmentId !== departmentId)
        throw new BadRequestException('The selected team must belong to the employee department');
    }
    const data = {
      firstName: input.firstName?.trim(),
      lastName: input.lastName?.trim(),
      jobTitle: input.jobTitle?.trim(),
      departmentId: input.departmentId === undefined ? undefined : input.departmentId || null,
      managerId: input.managerId === undefined ? undefined : input.managerId || null,
      locationId: input.locationId === undefined ? undefined : input.locationId || null,
      teamId:
        input.teamId === undefined
          ? input.departmentId !== undefined && input.departmentId !== employee.departmentId
            ? null
            : undefined
          : input.teamId || null,
      status: input.status,
    };
    const before = this.snapshot(employee);
    return this.prisma.$transaction(async (tx) => {
      if (input.status === 'OFFBOARDED' && employee.status !== 'OFFBOARDED' && employee.userId)
        await assertHrContinuity(tx, auth.organizationId, employee.userId);
      const updated = await tx.employee.update({
        where: { id },
        data,
        include: { department: { select: { name: true } }, team: { select: { name: true } } },
      });
      const after = this.snapshot(updated);
      const changeType =
        input.status && input.status !== employee.status
          ? 'STATUS'
          : input.departmentId !== undefined ||
              input.managerId !== undefined ||
              input.locationId !== undefined ||
              input.teamId !== undefined ||
              input.jobTitle !== undefined
            ? 'ASSIGNMENT'
            : 'PROFILE';
      const change = await tx.employeeChange.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: id,
          actorUserId: auth.userId,
          changeType,
          reason: input.reason.trim(),
          before,
          after,
          effectiveAt,
        },
      });
      const statusChanged = updated.status !== employee.status;
      const assignmentChanged = updated.departmentId !== employee.departmentId || updated.teamId !== employee.teamId;
      const factEffectiveAt =
        statusChanged || assignmentChanged
          ? await this.chronologicalEffectiveAt(tx, auth.organizationId, id, change.effectiveAt)
          : change.effectiveAt;
      if (statusChanged) {
        await tx.employeeWorkforceFact.create({
          data: workforceFactData({
            employee: updated,
            previous: employee,
            eventType:
              updated.status === 'OFFBOARDED' && employee.status !== 'OFFBOARDED' ? 'EMPLOYMENT_END' : 'STATUS_CHANGE',
            effectiveAt: factEffectiveAt,
            source: 'EMPLOYEE_CHANGE',
            sourceKey: `employee-change:${change.id}:status`,
            recordedByUserId: auth.userId,
          }),
        });
        if (updated.status === 'OFFBOARDED' && updated.userId) {
          await tx.user.update({ where: { id: updated.userId }, data: { status: 'SUSPENDED' } });
          const revoked = await tx.session.deleteMany({ where: { userId: updated.userId } });
          const revokedAt = new Date();
          await tx.passwordResetToken.updateMany({
            where: { userId: updated.userId, usedAt: null },
            data: { usedAt: revokedAt },
          });
          await tx.otpChallenge.updateMany({
            where: { userId: updated.userId, usedAt: null },
            data: { usedAt: revokedAt },
          });
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'EMPLOYEE_ACCESS_REVOKED',
              resourceType: 'User',
              resourceId: updated.userId,
              metadata: { employeeId: updated.id, sessionsRevoked: revoked.count },
            },
          });
        }
      }
      if (assignmentChanged) {
        await tx.employeeWorkforceFact.create({
          data: workforceFactData({
            employee: updated,
            previous: employee,
            eventType: 'ASSIGNMENT_CHANGE',
            effectiveAt: factEffectiveAt,
            source: 'EMPLOYEE_CHANGE',
            sourceKey: `employee-change:${change.id}:assignment`,
            recordedByUserId: auth.userId,
          }),
        });
      }
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'EMPLOYEE_RECORD_UPDATED',
          resourceType: 'Employee',
          resourceId: id,
          reason: input.reason.trim(),
          metadata: { changeType, effectiveAt: input.effectiveAt },
        },
      });
      return updated;
    });
  }

  async updateContact(auth: AuthContext, id: string, input: UpdateEmployeeContactDto) {
    if (id !== auth.employeeId && !hasOrganizationHrAccess(auth))
      throw new ForbiddenException('You can only update your own contact information');
    const employee = await this.prisma.employee.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    let dateOfBirth: Date | null | undefined;
    if (input.dateOfBirth === null) dateOfBirth = null;
    else if (input.dateOfBirth !== undefined) {
      dateOfBirth = new Date(`${input.dateOfBirth.slice(0, 10)}T00:00:00.000Z`);
      const now = new Date();
      const earliest = new Date(Date.UTC(now.getUTCFullYear() - 120, now.getUTCMonth(), now.getUTCDate()));
      if (Number.isNaN(dateOfBirth.getTime()) || dateOfBirth >= now || dateOfBirth < earliest)
        throw new BadRequestException('Date of birth must be a valid past date within the last 120 years');
    }
    const clean = (value?: string | null) => (value === undefined ? undefined : value?.trim() || null);
    const data = {
      dateOfBirth,
      personalEmail: clean(input.personalEmail),
      phone: clean(input.phone),
      addressLine: clean(input.addressLine),
      city: clean(input.city),
      emergencyContactName: clean(input.emergencyContactName),
      emergencyContactPhone: clean(input.emergencyContactPhone),
    };
    const before = this.snapshot(employee);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.employee.update({ where: { id }, data });
      await tx.employeeChange.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: id,
          actorUserId: auth.userId,
          changeType: 'CONTACT',
          reason: input.reason.trim(),
          before,
          after: this.snapshot(updated),
          effectiveAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'EMPLOYEE_CONTACT_UPDATED',
          resourceType: 'Employee',
          resourceId: id,
          reason: input.reason.trim(),
        },
      });
      return updated;
    });
  }

  async updateStatutory(auth: AuthContext, id: string, input: UpdateEmployeeStatutoryDto) {
    requireOrganizationHr(auth);
    const employee = await this.prisma.employee.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!employee) throw new NotFoundException('Employee not found');
    const clean = (value?: string | null) => (value === undefined ? undefined : value?.trim().toUpperCase() || null);
    const data = {
      employmentType: input.employmentType,
      probationEndDate: input.probationEndDate
        ? new Date(input.probationEndDate)
        : input.probationEndDate === null
          ? null
          : undefined,
      panNumber: clean(input.panNumber),
      uanNumber: clean(input.uanNumber),
      esicNumber: clean(input.esicNumber),
      taxRegime: input.taxRegime,
      bankAccountLast4: clean(input.bankAccountLast4),
      bankIfsc: clean(input.bankIfsc),
    };
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.employee.update({ where: { id }, data });
      await tx.employeeChange.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: id,
          actorUserId: auth.userId,
          changeType: 'STATUTORY',
          reason: input.reason.trim(),
          before: {
            employmentType: employee.employmentType,
            probationEndDate: employee.probationEndDate,
            taxRegime: employee.taxRegime,
          },
          after: {
            employmentType: updated.employmentType,
            probationEndDate: updated.probationEndDate,
            taxRegime: updated.taxRegime,
          },
          effectiveAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'EMPLOYEE_STATUTORY_UPDATED',
          resourceType: 'Employee',
          resourceId: id,
          reason: input.reason.trim(),
        },
      });
      return {
        ...updated,
        panNumber: this.mask(updated.panNumber, 4),
        uanNumber: this.mask(updated.uanNumber, 4),
        esicNumber: this.mask(updated.esicNumber, 4),
        bankIfsc: updated.bankIfsc ? `${updated.bankIfsc.slice(0, 4)}•••••••` : null,
      };
    });
  }

  private mask(value: string | null, visible: number) {
    return value ? `${'•'.repeat(Math.max(0, value.length - visible))}${value.slice(-visible)}` : null;
  }

  async create(auth: AuthContext, input: CreateEmployeeDto, allowElevatedAccess = false) {
    requireOrganizationHr(auth);
    if (!allowElevatedAccess && (input.role !== 'EMPLOYEE' || input.scope !== 'SELF'))
      throw new BadRequestException('People creation always provisions Employee access with self scope');
    this.validateAccess(input.role, input.scope, input.departmentId);
    const email = input.workEmail.trim().toLowerCase();
    if (
      await this.prisma.user.findUnique({
        where: { organizationId_email: { organizationId: auth.organizationId, email } },
      })
    ) {
      throw new ConflictException('A user with this work email already exists');
    }
    const [department, organization, team, manager] = await Promise.all([
      this.prisma.department.findFirst({ where: { id: input.departmentId, organizationId: auth.organizationId } }),
      this.prisma.organization.findUnique({ where: { id: auth.organizationId }, select: { name: true } }),
      input.teamId
        ? this.prisma.team.findFirst({ where: { id: input.teamId, organizationId: auth.organizationId } })
        : Promise.resolve(null),
      input.managerId
        ? this.prisma.employee.findFirst({ where: { id: input.managerId, organizationId: auth.organizationId } })
        : Promise.resolve(null),
    ]);
    if (!department) throw new NotFoundException('Department not found');
    if (input.teamId && (!team || team.departmentId !== department.id))
      throw new BadRequestException('Team must belong to the selected department');
    if (input.managerId && !manager) throw new NotFoundException('Manager not found');
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const joinedAt = input.joinedAt ? new Date(input.joinedAt) : new Date();
    if (Number.isNaN(joinedAt.getTime())) throw new BadRequestException('Joining date is invalid');
    const result = await this.prisma
      .$transaction(
        async (tx) => {
          await this.assertEmployeeSeatAvailable(tx, auth.organizationId);
          const user = await tx.user.create({
            data: { organizationId: auth.organizationId, email, status: 'INVITED' },
          });
          const employee = await tx.employee.create({
            data: {
              organizationId: auth.organizationId,
              userId: user.id,
              employeeNumber: input.employeeNumber.trim(),
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              workEmail: email,
              jobTitle: input.jobTitle.trim(),
              departmentId: department.id,
              teamId: team?.id,
              managerId: input.managerId,
              status: 'PREBOARDING',
              joinedAt,
            },
            include: { department: { select: { name: true } }, team: { select: { name: true } } },
          });
          const leavePolicies = await tx.leavePolicy.findMany({
            where: { organizationId: auth.organizationId, active: true },
          });
          if (leavePolicies.length)
            await tx.leaveBalance.createMany({
              data: leavePolicies.map((policy) => ({
                organizationId: auth.organizationId,
                employeeId: employee.id,
                policyId: policy.id,
                year: joinedAt.getUTCFullYear(),
                entitled: policy.annualDays,
              })),
            });
          await tx.employeeWorkforceFact.create({
            data: workforceFactData({
              employee,
              eventType: 'EMPLOYMENT_START',
              effectiveAt: joinedAt,
              source: 'EMPLOYEE_CREATE',
              sourceKey: `employee:${employee.id}:start`,
              recordedByUserId: auth.userId,
            }),
          });
          await tx.roleAssignment.create({
            data: {
              organizationId: auth.organizationId,
              userId: user.id,
              role: 'EMPLOYEE',
              scope: 'SELF',
            },
          });
          if (input.role !== 'EMPLOYEE') {
            await tx.roleAssignment.create({
              data: {
                organizationId: auth.organizationId,
                userId: user.id,
                role: input.role,
                scope: input.scope,
                departmentId: input.scope === 'DEPARTMENT' ? department.id : null,
              },
            });
          }
          const invitation = await tx.invitation.create({
            data: {
              organizationId: auth.organizationId,
              email,
              tokenHash,
              role: input.role,
              scope: input.scope,
              expiresAt: new Date(Date.now() + 72 * 3_600_000),
            },
          });
          await tx.emailOutbox.create({
            data: {
              organizationId: auth.organizationId,
              recipient: email,
              template: 'EMPLOYEE_ACTIVATION',
              subject: 'Activate your CitiSphere account',
              payload: {
                firstName: input.firstName.trim(),
                organizationName: organization?.name ?? auth.organizationSlug,
                organizationSlug: auth.organizationSlug,
                invitationId: invitation.id,
                activationUrl: this.activationUrl(token),
                expiresInHours: 72,
              },
            },
          });
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'EMPLOYEE_INVITED',
              resourceType: 'Employee',
              resourceId: employee.id,
              metadata: { email, role: input.role },
            },
          });
          return { employee, invitation };
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error: unknown) => {
        if (isSerializationConflict(error))
          throw new ConflictException('Employee capacity changed while creating the account. Try again.');
        if ((error as { code?: string }).code === 'P2002')
          throw new ConflictException('That work email or employee number already exists in this organization');
        throw error;
      });
    return {
      ...result,
      activationToken: isProductionLike() ? undefined : token,
      activationUrl: this.developmentLink(token),
      delivery: isProductionLike() ? 'QUEUED' : 'DEVELOPMENT_TOKEN_RETURNED',
    };
  }

  async createInvitation(auth: AuthContext, input: CreateInvitationDto) {
    this.validateAccess(input.roleCode, input.scopeType, input.departmentId);
    const result = await this.create(
      auth,
      {
        employeeNumber: input.employeeNumber,
        firstName: input.firstName,
        lastName: input.lastName,
        workEmail: input.email,
        jobTitle: input.jobTitle,
        departmentId: input.departmentId,
        teamId: input.teamId,
        managerId: input.managerId,
        joinedAt: input.joinedAt,
        role: input.roleCode,
        scope: input.scopeType,
      },
      true,
    );
    return this.invitationView(auth, result.invitation.id, result.activationUrl);
  }

  async listInvitations(auth: AuthContext) {
    requireOrganizationHr(auth);
    await this.prisma.invitation.updateMany({
      where: { organizationId: auth.organizationId, status: 'PENDING', expiresAt: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });
    const rows = await this.prisma.invitation.findMany({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return Promise.all(rows.map((row) => this.invitationView(auth, row.id)));
  }

  async resendInvitation(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const invitation = await this.prisma.invitation.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status === 'ACCEPTED') throw new BadRequestException('Activated accounts cannot be invited again');
    const recent = await this.prisma.emailOutbox.findFirst({
      where: {
        organizationId: auth.organizationId,
        recipient: invitation.email,
        template: 'EMPLOYEE_ACTIVATION',
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
    });
    if (recent) throw new BadRequestException('Wait one minute before resending this invitation');
    const [user, organization] = await Promise.all([
      this.prisma.user.findUnique({
        where: { organizationId_email: { organizationId: auth.organizationId, email: invitation.email } },
        include: { employee: true },
      }),
      this.prisma.organization.findUnique({ where: { id: auth.organizationId }, select: { name: true } }),
    ]);
    if (!user?.employee) throw new NotFoundException('Invited employee account is unavailable');
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 72 * 3_600_000);
    await this.prisma.$transaction([
      this.prisma.invitation.update({
        where: { id },
        data: {
          tokenHash: createHash('sha256').update(token).digest('hex'),
          status: 'PENDING',
          expiresAt,
          acceptedAt: null,
        },
      }),
      this.prisma.emailOutbox.create({
        data: {
          organizationId: auth.organizationId,
          recipient: invitation.email,
          template: 'EMPLOYEE_ACTIVATION',
          subject: 'Your new CitiSphere activation link',
          payload: {
            firstName: user.employee.firstName,
            organizationName: organization?.name ?? auth.organizationSlug,
            organizationSlug: auth.organizationSlug,
            invitationId: id,
            activationUrl: this.activationUrl(token),
            expiresInHours: 72,
          },
        },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: invitation.status === 'REVOKED' ? 'INVITATION_REISSUED' : 'INVITATION_RESENT',
          resourceType: 'Invitation',
          resourceId: id,
          metadata: { email: invitation.email },
        },
      }),
    ]);
    return this.invitationView(auth, id, this.developmentLink(token));
  }

  async revokeInvitation(auth: AuthContext, id: string) {
    requireOrganizationHr(auth);
    const invitation = await this.prisma.invitation.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status !== 'PENDING') throw new BadRequestException('Only pending invitations can be revoked');
    await this.prisma.$transaction([
      this.prisma.invitation.update({ where: { id }, data: { status: 'REVOKED' } }),
      this.prisma.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'INVITATION_REVOKED',
          resourceType: 'Invitation',
          resourceId: id,
          metadata: { email: invitation.email },
        },
      }),
    ]);
    return { revoked: true };
  }

  async listUserAccess(auth: AuthContext) {
    requireOrganizationHr(auth);
    return this.prisma.user.findMany({
      where: { organizationId: auth.organizationId, employee: { isNot: null } },
      select: {
        id: true,
        email: true,
        status: true,
        employee: {
          select: {
            id: true,
            employeeNumber: true,
            firstName: true,
            lastName: true,
            jobTitle: true,
            departmentId: true,
            department: { select: { id: true, name: true } },
          },
        },
        assignments: {
          select: { role: true, scope: true, departmentId: true, department: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { email: 'asc' },
    });
  }

  async updateUserAccess(auth: AuthContext, userId: string, input: UpdateUserAccessDto) {
    requireOrganizationHr(auth);
    this.validateAccess(input.roleCode, input.scopeType, input.departmentId ?? '');
    const [target, department] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: userId, organizationId: auth.organizationId },
        include: { employee: true, assignments: true },
      }),
      input.scopeType === 'DEPARTMENT'
        ? this.prisma.department.findFirst({
            where: { id: input.departmentId, organizationId: auth.organizationId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!target?.employee) throw new NotFoundException('Employee account not found');
    if (input.scopeType === 'DEPARTMENT' && !department)
      throw new BadRequestException('Department scope must use a department in this organization');
    const removesOrganizationHr =
      target.assignments.some((assignment) => assignment.role === 'HR' && assignment.scope === 'ORGANIZATION') &&
      !(input.roleCode === 'HR' && input.scopeType === 'ORGANIZATION');
    const applyAccessChange = async (tx: Prisma.TransactionClient) => {
      if (removesOrganizationHr) await assertHrContinuity(tx, auth.organizationId, userId);
      await tx.roleAssignment.deleteMany({ where: { organizationId: auth.organizationId, userId } });
      await tx.roleAssignment.create({
        data: { organizationId: auth.organizationId, userId, role: 'EMPLOYEE', scope: 'SELF' },
      });
      if (input.roleCode !== 'EMPLOYEE') {
        await tx.roleAssignment.create({
          data: {
            organizationId: auth.organizationId,
            userId,
            role: input.roleCode,
            scope: input.scopeType,
            departmentId: input.scopeType === 'DEPARTMENT' ? department!.id : null,
          },
        });
      }
      await tx.invitation.updateMany({
        where: { organizationId: auth.organizationId, email: target.email, status: 'PENDING' },
        data: { role: input.roleCode, scope: input.scopeType },
      });
      await tx.session.deleteMany({ where: { organizationId: auth.organizationId, userId } });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'USER_ACCESS_UPDATED',
          resourceType: 'User',
          resourceId: userId,
          metadata: {
            before: target.assignments.map((assignment) => ({
              role: assignment.role,
              scope: assignment.scope,
              departmentId: assignment.departmentId,
            })),
            after: {
              role: input.roleCode,
              scope: input.scopeType,
              departmentId: input.scopeType === 'DEPARTMENT' ? department!.id : null,
            },
          },
        },
      });
    };
    // Serializable: two HRs removing each other concurrently must not both pass the continuity check.
    await this.prisma.$transaction(applyAccessChange, { isolationLevel: 'Serializable' });
    return { updated: true, sessionsRevoked: true };
  }

  async importInvitations(auth: AuthContext, csv: string) {
    const preview = await this.previewInvitations(auth, csv);
    let invited = 0;
    const errors = preview.rows
      .filter((row) => row.errors.length)
      .map((row) => ({ row: row.row, message: row.errors.join('; ') }));
    for (const record of preview.rows.filter((row) => !row.errors.length)) {
      try {
        await this.createInvitation(auth, {
          email: record.email,
          firstName: record.firstName,
          lastName: record.lastName,
          employeeNumber: record.employeeNumber,
          jobTitle: record.jobTitle,
          departmentId: record.departmentId,
          teamId: record.teamId || undefined,
          managerId: record.managerId || undefined,
          joinedAt: record.joinedAt || undefined,
          roleCode: 'EMPLOYEE',
          scopeType: 'SELF',
        });
        invited += 1;
      } catch (error) {
        errors.push({ row: record.row, message: error instanceof Error ? error.message : 'Unable to invite employee' });
      }
    }
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'EMPLOYEE_IMPORT_COMPLETED',
        resourceType: 'Organization',
        resourceId: auth.organizationId,
        metadata: { total: preview.total, invited, failed: errors.length },
      },
    });
    return { invited, failed: errors.length, errors };
  }

  async previewInvitations(auth: AuthContext, csv: string) {
    requireOrganizationHr(auth);
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new BadRequestException('CSV must include a header and at least one employee row');
    if (lines.length > 201) throw new BadRequestException('Import up to 200 employees at a time');
    const headers = this.csvLine(lines[0]!).map((value) => value.trim());
    const required = ['email', 'firstName', 'lastName', 'employeeNumber', 'jobTitle', 'departmentCode'];
    if (required.some((field) => !headers.includes(field)))
      throw new BadRequestException(`CSV headers must include: ${required.join(', ')}`);
    const [departments, teams, users, employees] = await Promise.all([
      this.prisma.department.findMany({
        where: { organizationId: auth.organizationId },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.team.findMany({
        where: { organizationId: auth.organizationId },
        select: { id: true, code: true, name: true, departmentId: true },
      }),
      this.prisma.user.findMany({ where: { organizationId: auth.organizationId }, select: { email: true } }),
      this.prisma.employee.findMany({
        where: { organizationId: auth.organizationId },
        select: { id: true, employeeNumber: true, workEmail: true },
      }),
    ]);
    const departmentMap = new Map(departments.map((item) => [item.code.toLowerCase(), item]));
    const teamMap = new Map(teams.map((item) => [item.code.toLowerCase(), item]));
    const managerMap = new Map(employees.map((item) => [item.workEmail.toLowerCase(), item]));
    const existingEmails = new Set(users.map((item) => item.email.toLowerCase()));
    const existingNumbers = new Set(employees.map((item) => item.employeeNumber.toLowerCase()));
    const seenEmails = new Set<string>();
    const seenNumbers = new Set<string>();
    const rows = lines.slice(1).map((line, index) => {
      const values = this.csvLine(line);
      const raw = Object.fromEntries(headers.map((header, column) => [header, values[column]?.trim() ?? '']));
      const email = (raw.email ?? '').toLowerCase();
      const employeeNumber = raw.employeeNumber ?? '';
      const departmentCode = (raw.departmentCode ?? '').toUpperCase();
      const roleCode = (raw.roleCode || 'EMPLOYEE').toUpperCase();
      const scopeType = (raw.scopeType || 'SELF').toUpperCase();
      const department = departmentMap.get(departmentCode.toLowerCase());
      const teamCode = (raw.teamCode ?? '').toUpperCase();
      const team = teamCode ? teamMap.get(teamCode.toLowerCase()) : undefined;
      const managerEmail = (raw.managerEmail ?? '').toLowerCase();
      const manager = managerEmail ? managerMap.get(managerEmail) : undefined;
      const joinedAt = raw.joiningDate ?? '';
      const errors: string[] = [];
      const warnings: string[] = [];
      for (const field of ['email', 'firstName', 'lastName', 'employeeNumber', 'jobTitle', 'departmentCode'])
        if (!raw[field]) errors.push(`${field} is required`);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email is invalid');
      if (roleCode !== 'EMPLOYEE' || scopeType !== 'SELF')
        errors.push('Bulk import provisions EMPLOYEE with SELF scope; assign elevated access in Company Access');
      if (!department) errors.push(`departmentCode ${departmentCode || '(empty)'} was not found`);
      if (teamCode && !team) errors.push(`teamCode ${teamCode} was not found`);
      if (team && department && team.departmentId !== department.id)
        errors.push(`teamCode ${teamCode} does not belong to departmentCode ${departmentCode}`);
      if (managerEmail && !manager) errors.push(`managerEmail ${managerEmail} was not found in this company`);
      if (joinedAt && Number.isNaN(new Date(joinedAt).getTime())) errors.push('joiningDate is invalid');
      if (!joinedAt) warnings.push('joiningDate omitted; the import date will be used');
      if (existingEmails.has(email)) errors.push('email already exists in this company');
      if (existingNumbers.has(employeeNumber.toLowerCase()))
        errors.push('employeeNumber already exists in this company');
      if (seenEmails.has(email)) errors.push('email is duplicated in this file');
      if (seenNumbers.has(employeeNumber.toLowerCase())) errors.push('employeeNumber is duplicated in this file');
      if (email) seenEmails.add(email);
      if (employeeNumber) seenNumbers.add(employeeNumber.toLowerCase());
      return {
        row: index + 2,
        email,
        firstName: raw.firstName ?? '',
        lastName: raw.lastName ?? '',
        employeeNumber,
        jobTitle: raw.jobTitle ?? '',
        roleCode,
        scopeType,
        departmentCode,
        departmentId: department?.id ?? '',
        departmentName: department?.name ?? '',
        teamCode,
        teamId: team?.id ?? '',
        teamName: team?.name ?? '',
        managerEmail,
        managerId: manager?.id ?? '',
        joinedAt,
        warnings,
        errors: [...new Set(errors)],
      };
    });
    return {
      total: rows.length,
      valid: rows.filter((row) => !row.errors.length).length,
      invalid: rows.filter((row) => row.errors.length).length,
      warnings: rows.filter((row) => row.warnings.length).length,
      rows,
    };
  }

  private validateAccess(
    role: CreateInvitationDto['roleCode'],
    scope: CreateInvitationDto['scopeType'],
    departmentId: string,
  ) {
    if (role === 'EMPLOYEE' && scope !== 'SELF') throw new BadRequestException('Employee access must use self scope');
    if (role === 'HR' && scope !== 'ORGANIZATION')
      throw new BadRequestException('HR access must use organization scope');
    if (role === 'EXECUTIVE' && !['DEPARTMENT', 'ORGANIZATION'].includes(scope))
      throw new BadRequestException('Executive access must use department or organization scope');
    if (scope === 'DEPARTMENT' && !departmentId)
      throw new BadRequestException('Department scope requires a department');
  }

  private csvLine(line: string) {
    const values: string[] = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index]!;
      if (character === '"' && line[index + 1] === '"' && quoted) {
        value += '"';
        index += 1;
      } else if (character === '"') quoted = !quoted;
      else if (character === ',' && !quoted) {
        values.push(value);
        value = '';
      } else value += character;
    }
    values.push(value);
    return values;
  }

  private async invitationView(auth: AuthContext, id: string, activationUrl?: string) {
    const invitation = await this.prisma.invitation.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!invitation) throw new NotFoundException('Invitation not found');
    const [user, delivery] = await Promise.all([
      this.prisma.user.findUnique({
        where: { organizationId_email: { organizationId: auth.organizationId, email: invitation.email } },
        include: { employee: { include: { department: { select: { name: true } } } } },
      }),
      this.prisma.emailOutbox.findFirst({
        where: { organizationId: auth.organizationId, recipient: invitation.email, template: 'EMPLOYEE_ACTIVATION' },
        orderBy: { createdAt: 'desc' },
        select: { status: true, attempts: true, lastError: true, sentAt: true },
      }),
    ]);
    return {
      id: invitation.id,
      email: invitation.email,
      firstName: user?.employee?.firstName ?? '',
      lastName: user?.employee?.lastName ?? '',
      employeeNumber: user?.employee?.employeeNumber ?? '',
      jobTitle: user?.employee?.jobTitle ?? '',
      roleCode: invitation.role,
      scopeType: invitation.scope,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      department: user?.employee?.department ?? null,
      delivery: delivery ?? { status: 'PENDING', attempts: 0, lastError: null, sentAt: null },
      activationUrl,
    };
  }
}
