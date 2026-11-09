import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { requireOrganizationHr, resolveOrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { workforceFactData } from '../insights/workforce-history.fact';
import { isSerializationConflict } from '../prisma/prisma-errors';
import {
  ConvertCandidateDto,
  CreateApplicationDto,
  CreateJobDto,
  UpdateApplicationStageDto,
  UpdateJobDto,
} from './recruitment.dto';
import { isProductionLike } from '../runtime-environment';

@Injectable()
export class RecruitmentService {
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
  private canManage(auth: AuthContext) {
    return auth.roles.some((item) => item.role === 'HR' && item.scope === 'ORGANIZATION');
  }
  private departmentScope(auth: AuthContext) {
    return auth.roles.find((item) => item.role === 'EXECUTIVE' && item.scope === 'DEPARTMENT')?.departmentId;
  }
  /**
   * Aggregate seat usage per opening. Counts only, so it is safe for Executives:
   * an OFFER reserves a seat, a HIRED application fills one.
   */
  private async seatUsage(organizationId: string, jobOpeningIds: string[]) {
    const usage = new Map<string, { reservedByOffers: number; filled: number }>();
    if (!jobOpeningIds.length) return usage;
    const groups = await this.prisma.jobApplication.groupBy({
      by: ['jobOpeningId', 'stage'],
      where: { organizationId, jobOpeningId: { in: jobOpeningIds }, stage: { in: ['OFFER', 'HIRED'] } },
      _count: { _all: true },
    });
    for (const group of groups) {
      const entry = usage.get(group.jobOpeningId) ?? { reservedByOffers: 0, filled: 0 };
      if (group.stage === 'OFFER') entry.reservedByOffers = group._count._all;
      else entry.filled = group._count._all;
      usage.set(group.jobOpeningId, entry);
    }
    return usage;
  }
  private capacity(approved: number, used?: { reservedByOffers: number; filled: number }) {
    const reservedByOffers = used?.reservedByOffers ?? 0;
    const filled = used?.filled ?? 0;
    return { approved, reservedByOffers, filled, available: Math.max(0, approved - reservedByOffers - filled) };
  }
  async demands(auth: AuthContext) {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    const demands = await this.prisma.recruitmentDemand.findMany({
      where: {
        organizationId: access.organizationId,
        ...(access.kind === 'DEPARTMENT' ? { departmentId: access.departmentId } : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        workforcePlan: {
          select: {
            id: true,
            name: true,
            status: true,
            workforceGap: true,
            planningPeriodStart: true,
            planningPeriodEnd: true,
          },
        },
        jobOpening: {
          select: { id: true, title: true, headcount: true, status: true, createdAt: true },
        },
        createdBy: { select: { id: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const usage = await this.seatUsage(
      access.organizationId,
      demands.flatMap((demand) => (demand.jobOpening ? [demand.jobOpening.id] : [])),
    );
    return demands.map((demand) => ({
      ...demand,
      capacity: this.capacity(
        demand.requiredHeadcount,
        demand.jobOpening ? usage.get(demand.jobOpening.id) : undefined,
      ),
    }));
  }
  async createDemandFromWorkforcePlan(auth: AuthContext, workforcePlanId: string) {
    const access = requireOrganizationHr(auth);
    const plan = await this.prisma.workforcePlan.findFirst({
      where: { id: workforcePlanId, organizationId: access.organizationId },
      select: {
        id: true,
        organizationId: true,
        departmentId: true,
        status: true,
        workforceGap: true,
        teamAllocation: true,
      },
    });
    if (!plan) throw new NotFoundException('Workforce plan not found');
    if (plan.status !== 'APPROVED')
      throw new ConflictException('Only an APPROVED workforce plan can create recruitment demand');
    if (plan.workforceGap <= 0) throw new BadRequestException('Recruitment demand requires a positive workforce gap');
    if (await this.prisma.recruitmentDemand.findUnique({ where: { workforcePlanId: plan.id }, select: { id: true } }))
      throw new ConflictException('Recruitment demand already exists for this workforce plan');
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const demand = await transaction.recruitmentDemand.create({
          data: {
            organizationId: plan.organizationId,
            departmentId: plan.departmentId,
            workforcePlanId: plan.id,
            requiredHeadcount: plan.workforceGap,
            ...(plan.teamAllocation ? { teamAllocation: plan.teamAllocation } : {}),
            createdByUserId: auth.userId,
          },
          include: {
            department: { select: { id: true, name: true } },
            workforcePlan: { select: { id: true, name: true, status: true, workforceGap: true } },
          },
        });
        await transaction.auditLog.create({
          data: {
            organizationId: plan.organizationId,
            actorUserId: auth.userId,
            action: 'RECRUITMENT_DEMAND_CREATED',
            resourceType: 'RecruitmentDemand',
            resourceId: demand.id,
            metadata: {
              workforcePlanId: plan.id,
              departmentId: plan.departmentId,
              requiredHeadcount: plan.workforceGap,
            },
          },
        });
        await transaction.auditLog.create({
          data: {
            organizationId: plan.organizationId,
            actorUserId: auth.userId,
            action: 'WORKFORCE_PLAN_RECRUITMENT_LINKED',
            resourceType: 'WorkforcePlan',
            resourceId: plan.id,
            metadata: { recruitmentDemandId: demand.id, requiredHeadcount: plan.workforceGap },
          },
        });
        return demand;
      });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002')
        throw new ConflictException('Recruitment demand already exists for this workforce plan');
      throw error;
    }
  }
  async jobs(auth: AuthContext) {
    const departmentId = this.departmentScope(auth);
    const jobs = await this.prisma.jobOpening.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(this.canManage(auth) ? {} : departmentId ? { departmentId } : { id: '__none__' }),
      },
      include: {
        department: true,
        recruitmentDemand: {
          select: {
            id: true,
            requiredHeadcount: true,
            workforcePlan: { select: { id: true, name: true } },
          },
        },
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const usage = await this.seatUsage(
      auth.organizationId,
      jobs.map((job) => job.id),
    );
    return jobs.map((job) => ({ ...job, capacity: this.capacity(job.headcount, usage.get(job.id)) }));
  }
  applications(auth: AuthContext) {
    requireOrganizationHr(auth);
    return this.prisma.jobApplication.findMany({
      where: {
        organizationId: auth.organizationId,
      },
      include: {
        candidate: true,
        employee: { select: { id: true, employeeNumber: true, status: true } },
        jobOpening: {
          select: { id: true, title: true, departmentId: true, department: { select: { id: true, name: true } } },
        },
      },
      orderBy: { appliedAt: 'desc' },
    });
  }
  async createJob(auth: AuthContext, input: CreateJobDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const demand = input.recruitmentDemandId
      ? await this.prisma.recruitmentDemand.findFirst({
          where: { id: input.recruitmentDemandId, organizationId: auth.organizationId },
          select: {
            id: true,
            departmentId: true,
            requiredHeadcount: true,
            status: true,
            workforcePlan: { select: { id: true, status: true } },
            jobOpening: { select: { id: true } },
          },
        })
      : null;
    if (input.recruitmentDemandId && !demand) throw new NotFoundException('Recruitment demand not found');
    if (demand?.jobOpening) throw new ConflictException('A job opening already exists for this recruitment demand');
    if (demand && demand.status !== 'OPEN')
      throw new ConflictException('Only open recruitment demand can create a job opening');
    if (demand && demand.workforcePlan.status !== 'APPROVED')
      throw new ConflictException('Recruitment demand must remain linked to an approved workforce plan');
    if (demand && input.headcount !== demand.requiredHeadcount)
      throw new BadRequestException('Job-opening headcount must match the approved recruitment demand');
    if (demand?.departmentId && input.departmentId !== demand.departmentId)
      throw new BadRequestException('Job-opening department must match the recruitment demand');

    const departmentId = demand?.departmentId ?? input.departmentId ?? null;
    if (
      departmentId &&
      !(await this.prisma.department.findFirst({
        where: { id: departmentId, organizationId: auth.organizationId },
      }))
    )
      throw new NotFoundException('Department not found');

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const job = await transaction.jobOpening.create({
          data: {
            organizationId: auth.organizationId,
            departmentId,
            recruitmentDemandId: demand?.id ?? null,
            title: input.title.trim(),
            description: input.description.trim(),
            location: input.location.trim(),
            employmentType: input.employmentType.trim(),
            headcount: input.headcount,
            status: input.status,
            createdByUserId: auth.userId,
          },
          include: {
            department: { select: { id: true, name: true } },
            recruitmentDemand: {
              select: {
                id: true,
                requiredHeadcount: true,
                workforcePlan: { select: { id: true, name: true } },
              },
            },
          },
        });
        await transaction.auditLog.create({
          data: {
            organizationId: auth.organizationId,
            actorUserId: auth.userId,
            action: 'JOB_OPENING_CREATED',
            resourceType: 'JobOpening',
            resourceId: job.id,
            metadata: {
              title: job.title,
              headcount: job.headcount,
              recruitmentDemandId: demand?.id ?? null,
              workforcePlanId: demand?.workforcePlan.id ?? null,
            },
          },
        });
        if (demand)
          await transaction.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'RECRUITMENT_DEMAND_JOB_OPENING_LINKED',
              resourceType: 'RecruitmentDemand',
              resourceId: demand.id,
              metadata: {
                jobOpeningId: job.id,
                workforcePlanId: demand.workforcePlan.id,
                headcount: job.headcount,
              },
            },
          });
        return job;
      });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002')
        throw new ConflictException('A job opening already exists for this recruitment demand');
      throw error;
    }
  }
  async updateJob(auth: AuthContext, id: string, input: UpdateJobDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const job = await this.prisma.jobOpening.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!job) throw new NotFoundException('Job opening not found');
    if (job.recruitmentDemandId && input.departmentId !== undefined) {
      const demand = await this.prisma.recruitmentDemand.findFirst({
        where: { id: job.recruitmentDemandId, organizationId: auth.organizationId },
        select: { departmentId: true },
      });
      if (!demand) throw new NotFoundException('Recruitment demand not found');
      if (demand.departmentId && input.departmentId !== demand.departmentId)
        throw new BadRequestException('Job-opening department must match the recruitment demand');
    }
    if (
      input.departmentId &&
      !(await this.prisma.department.findFirst({
        where: { id: input.departmentId, organizationId: auth.organizationId },
      }))
    )
      throw new NotFoundException('Department not found');
    return this.prisma
      .$transaction(
        async (tx) => {
          if (input.status === 'OPEN' && job.status !== 'OPEN') {
            const filled = await tx.jobApplication.count({ where: { jobOpeningId: id, stage: 'HIRED' } });
            if (filled >= job.headcount)
              throw new ConflictException('A filled job opening cannot be reopened beyond its approved headcount');
            if (job.recruitmentDemandId) {
              const demand = await tx.recruitmentDemand.findFirst({
                where: { id: job.recruitmentDemandId, organizationId: auth.organizationId },
                select: { status: true, workforcePlan: { select: { status: true } } },
              });
              if (demand?.status !== 'OPEN' || demand.workforcePlan.status !== 'APPROVED')
                throw new ConflictException('This job opening is no longer backed by open approved recruitment demand');
            }
          }
          const updated = await tx.jobOpening.update({
            where: { id },
            data: {
              title: input.title?.trim(),
              description: input.description?.trim(),
              location: input.location?.trim(),
              employmentType: input.employmentType?.trim(),
              departmentId: input.departmentId,
              status: input.status,
            },
          });
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'JOB_OPENING_UPDATED',
              resourceType: 'JobOpening',
              resourceId: id,
              metadata: { previousStatus: job.status, status: updated.status },
            },
          });
          return updated;
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error: unknown) => {
        if (isSerializationConflict(error))
          throw new ConflictException('The job opening changed while updating it. Try again.');
        throw error;
      });
  }
  async createApplication(auth: AuthContext, input: CreateApplicationDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const job = await this.prisma.jobOpening.findFirst({
      where: { id: input.jobOpeningId, organizationId: auth.organizationId },
    });
    if (!job) throw new NotFoundException('Job opening not found');
    if (job.status !== 'OPEN') throw new ConflictException('Applications can only be added to an open job');
    const email = input.email.trim().toLowerCase();
    return this.prisma
      .$transaction(
        async (tx) => {
          const openJob = await tx.jobOpening.findFirst({
            where: { id: job.id, organizationId: auth.organizationId, status: 'OPEN' },
            select: { id: true },
          });
          if (!openJob) throw new ConflictException('Applications can only be added to an open job');
          const candidate = await tx.candidate.upsert({
            where: { organizationId_email: { organizationId: auth.organizationId, email } },
            update: {
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              phone: input.phone?.trim() || null,
              source: input.source.trim(),
            },
            create: {
              organizationId: auth.organizationId,
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              email,
              phone: input.phone?.trim() || null,
              source: input.source.trim(),
            },
          });
          if (
            await tx.jobApplication.findUnique({
              where: {
                organizationId_jobOpeningId_candidateId: {
                  organizationId: auth.organizationId,
                  jobOpeningId: openJob.id,
                  candidateId: candidate.id,
                },
              },
            })
          )
            throw new ConflictException('This candidate already has an application for the job');
          const application = await tx.jobApplication.create({
            data: {
              organizationId: auth.organizationId,
              jobOpeningId: openJob.id,
              candidateId: candidate.id,
              note: input.note?.trim() || null,
            },
            include: { candidate: true, jobOpening: true },
          });
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'JOB_APPLICATION_CREATED',
              resourceType: 'JobApplication',
              resourceId: application.id,
              metadata: { candidateId: candidate.id, jobOpeningId: openJob.id },
            },
          });
          return application;
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error: unknown) => {
        if (isSerializationConflict(error))
          throw new ConflictException('The job opening changed while adding the application');
        throw error;
      });
  }
  async updateStage(auth: AuthContext, id: string, input: UpdateApplicationStageDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const transitions: Record<string, string[]> = {
      APPLIED: ['SCREENING', 'REJECTED'],
      SCREENING: ['INTERVIEW', 'REJECTED'],
      INTERVIEW: ['OFFER', 'REJECTED'],
      OFFER: ['REJECTED'],
      HIRED: [],
      REJECTED: [],
    };
    return this.prisma
      .$transaction(
        async (tx) => {
          const application = await tx.jobApplication.findFirst({
            where: { id, organizationId: auth.organizationId },
            include: { jobOpening: { select: { id: true, status: true, headcount: true } } },
          });
          if (!application) throw new NotFoundException('Application not found');
          if (!transitions[application.stage]?.includes(input.stage))
            throw new BadRequestException(
              input.stage === 'HIRED'
                ? 'Use candidate conversion to complete a hire'
                : `An application cannot move from ${application.stage} to ${input.stage}`,
            );
          if (input.stage !== 'REJECTED' && application.jobOpening.status !== 'OPEN')
            throw new ConflictException('Only rejection is available after a job opening closes');
          if (input.stage === 'OFFER') {
            const seatsInUse = await tx.jobApplication.count({
              where: { jobOpeningId: application.jobOpening.id, stage: { in: ['OFFER', 'HIRED'] } },
            });
            if (seatsInUse >= application.jobOpening.headcount)
              throw new ConflictException(
                'Approved capacity for this opening is fully reserved by outstanding offers and hires. ' +
                  'Resolve an outstanding offer, or request more capacity through a new workforce plan.',
              );
          }
          const moved = await tx.jobApplication.updateMany({
            where: { id, organizationId: auth.organizationId, stage: application.stage },
            data: { stage: input.stage, note: input.note?.trim() || application.note },
          });
          if (moved.count !== 1) throw new ConflictException('The application changed while updating its stage');
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'APPLICATION_STAGE_CHANGED',
              resourceType: 'JobApplication',
              resourceId: id,
              metadata: { from: application.stage, to: input.stage },
            },
          });
          return tx.jobApplication.findUniqueOrThrow({ where: { id } });
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error: unknown) => {
        if (isSerializationConflict(error))
          throw new ConflictException('Approved capacity or this application changed concurrently. Try again.');
        throw error;
      });
  }

  async convertCandidate(auth: AuthContext, id: string, input: ConvertCandidateDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const application = await this.prisma.jobApplication.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { candidate: true, jobOpening: true },
    });
    if (!application) throw new NotFoundException('Application not found');
    if (application.employeeId)
      throw new ConflictException('This candidate is already connected to an employee record');
    if (application.stage !== 'OFFER')
      throw new BadRequestException('Move the candidate to offer before creating an employee record');
    if (application.jobOpening.status !== 'OPEN')
      throw new ConflictException('The candidate cannot be hired into a job that is not open');
    if (
      application.jobOpening.departmentId &&
      input.departmentId &&
      input.departmentId !== application.jobOpening.departmentId
    )
      throw new BadRequestException('Employee department must match the approved job opening');
    const departmentId = input.departmentId || application.jobOpening.departmentId;
    if (!departmentId) throw new BadRequestException('Select a department for the new employee');
    const [department, manager, existingUser, existingNumber, organization, template, leavePolicies] =
      await Promise.all([
        this.prisma.department.findFirst({ where: { id: departmentId, organizationId: auth.organizationId } }),
        input.managerId
          ? this.prisma.employee.findFirst({ where: { id: input.managerId, organizationId: auth.organizationId } })
          : Promise.resolve(null),
        this.prisma.user.findUnique({
          where: { organizationId_email: { organizationId: auth.organizationId, email: application.candidate.email } },
        }),
        this.prisma.employee.findUnique({
          where: {
            organizationId_employeeNumber: {
              organizationId: auth.organizationId,
              employeeNumber: input.employeeNumber.trim(),
            },
          },
        }),
        this.prisma.organization.findUnique({ where: { id: auth.organizationId }, select: { name: true } }),
        input.templateId
          ? this.prisma.lifecycleTemplate.findFirst({
              where: { id: input.templateId, organizationId: auth.organizationId, type: 'ONBOARDING', active: true },
              include: { tasks: { orderBy: { sortOrder: 'asc' } } },
            })
          : this.prisma.lifecycleTemplate.findFirst({
              where: { organizationId: auth.organizationId, type: 'ONBOARDING', active: true },
              include: { tasks: { orderBy: { sortOrder: 'asc' } } },
              orderBy: { createdAt: 'asc' },
            }),
        this.prisma.leavePolicy.findMany({ where: { organizationId: auth.organizationId, active: true } }),
      ]);
    if (!department) throw new NotFoundException('Department not found');
    if (input.managerId && !manager) throw new NotFoundException('Manager not found');
    if (existingUser) throw new ConflictException('An account with this candidate email already exists');
    if (existingNumber) throw new ConflictException('Employee number is already in use');
    if (input.templateId && !template) throw new NotFoundException('Active onboarding template not found');
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const startDate = new Date(input.startDate);
    const webOrigin = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0]!.trim();
    const activationUrl = `${webOrigin}/activate?token=${token}`;
    const fallback = [
      'Verify identity and employment records',
      'Prepare equipment and workspace',
      'Complete policy acknowledgements',
      'Schedule manager welcome meeting',
    ];
    const taskDefinitions = template?.tasks.length
      ? template.tasks
      : fallback.map((title, index) => ({ title, description: null, offsetDays: 0, sortOrder: index + 1 }));
    const result = await this.prisma
      .$transaction(
        async (tx) => {
          // The checks before this transaction can be stale: re-establish them from inside it.
          const current = await tx.jobApplication.findFirst({
            where: { id, organizationId: auth.organizationId },
            select: { stage: true, employeeId: true, jobOpening: { select: { status: true } } },
          });
          if (!current || current.employeeId || current.stage !== 'OFFER')
            throw new ConflictException('This application changed and is no longer an open offer');
          if (current.jobOpening.status !== 'OPEN')
            throw new ConflictException('The candidate cannot be hired into a job that is not open');
          await this.assertEmployeeSeatAvailable(tx, auth.organizationId);
          const hiredCount = await tx.jobApplication.count({
            where: { jobOpeningId: application.jobOpening.id, stage: 'HIRED' },
          });
          if (hiredCount >= application.jobOpening.headcount)
            throw new ConflictException('The job opening has already reached its approved headcount');
          const user = await tx.user.create({
            data: { organizationId: auth.organizationId, email: application.candidate.email, status: 'INVITED' },
          });
          const employee = await tx.employee.create({
            data: {
              organizationId: auth.organizationId,
              userId: user.id,
              employeeNumber: input.employeeNumber.trim(),
              firstName: application.candidate.firstName,
              lastName: application.candidate.lastName,
              workEmail: application.candidate.email,
              jobTitle: input.jobTitle?.trim() || application.jobOpening.title,
              departmentId,
              managerId: input.managerId || null,
              status: 'PREBOARDING',
              joinedAt: startDate,
            },
            include: { department: { select: { name: true } }, team: { select: { name: true } } },
          });
          await tx.employeeWorkforceFact.create({
            data: workforceFactData({
              employee,
              eventType: 'EMPLOYMENT_START',
              effectiveAt: startDate,
              source: 'RECRUITMENT_CONVERSION',
              sourceKey: `employee:${employee.id}:start`,
              recordedByUserId: auth.userId,
            }),
          });
          await tx.roleAssignment.create({
            data: { organizationId: auth.organizationId, userId: user.id, role: 'EMPLOYEE', scope: 'SELF' },
          });
          const invitation = await tx.invitation.create({
            data: {
              organizationId: auth.organizationId,
              email: user.email,
              tokenHash,
              role: 'EMPLOYEE',
              scope: 'SELF',
              expiresAt: new Date(Date.now() + 72 * 3_600_000),
            },
          });
          const plan = await tx.lifecyclePlan.create({
            data: {
              organizationId: auth.organizationId,
              employeeId: employee.id,
              templateId: template?.id,
              type: 'ONBOARDING',
              status: 'IN_PROGRESS',
              targetDate: startDate,
              tasks: {
                create: taskDefinitions.map((task) => {
                  const dueAt = new Date(startDate);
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
          });
          if (leavePolicies.length)
            await tx.leaveBalance.createMany({
              data: leavePolicies.map((policy) => ({
                organizationId: auth.organizationId,
                employeeId: employee.id,
                policyId: policy.id,
                year: startDate.getUTCFullYear(),
                entitled: policy.annualDays,
              })),
            });
          await tx.jobApplication.update({
            where: { id },
            data: { stage: 'HIRED', employeeId: employee.id, convertedAt: new Date() },
          });
          const openingFilled = hiredCount + 1 >= application.jobOpening.headcount;
          if (openingFilled) {
            await tx.jobOpening.update({ where: { id: application.jobOpening.id }, data: { status: 'CLOSED' } });
            if (application.jobOpening.recruitmentDemandId)
              await tx.recruitmentDemand.update({
                where: { id: application.jobOpening.recruitmentDemandId },
                data: { status: 'FULFILLED' },
              });
          }
          await tx.emailOutbox.create({
            data: {
              organizationId: auth.organizationId,
              recipient: user.email,
              template: 'EMPLOYEE_ACTIVATION',
              subject: `Welcome to ${organization?.name ?? auth.organizationSlug} — activate your CitiSphere account`,
              payload: {
                firstName: employee.firstName,
                organizationName: organization?.name ?? auth.organizationSlug,
                organizationSlug: auth.organizationSlug,
                invitationId: invitation.id,
                activationUrl,
                expiresInHours: 72,
              },
            },
          });
          await tx.auditLog.create({
            data: {
              organizationId: auth.organizationId,
              actorUserId: auth.userId,
              action: 'CANDIDATE_CONVERTED_TO_EMPLOYEE',
              resourceType: 'JobApplication',
              resourceId: id,
              metadata: { employeeId: employee.id, planId: plan.id, templateId: template?.id ?? null },
            },
          });
          if (openingFilled) {
            await tx.auditLog.create({
              data: {
                organizationId: auth.organizationId,
                actorUserId: auth.userId,
                action: 'JOB_OPENING_FILLED',
                resourceType: 'JobOpening',
                resourceId: application.jobOpening.id,
                metadata: {
                  hiredCount: hiredCount + 1,
                  approvedHeadcount: application.jobOpening.headcount,
                  recruitmentDemandId: application.jobOpening.recruitmentDemandId,
                },
              },
            });
            if (application.jobOpening.recruitmentDemandId)
              await tx.auditLog.create({
                data: {
                  organizationId: auth.organizationId,
                  actorUserId: auth.userId,
                  action: 'RECRUITMENT_DEMAND_FULFILLED',
                  resourceType: 'RecruitmentDemand',
                  resourceId: application.jobOpening.recruitmentDemandId,
                  metadata: { jobOpeningId: application.jobOpening.id },
                },
              });
          }
          return { employee, invitation, plan };
        },
        { isolationLevel: 'Serializable' },
      )
      .catch((error: unknown) => {
        if (isSerializationConflict(error))
          throw new ConflictException(
            'Employee or job opening capacity changed while completing this hire. Try again.',
          );
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')
          throw new ConflictException('This hire conflicts with an existing account or employee number');
        throw error;
      });
    return {
      ...result,
      activationUrl: isProductionLike() ? undefined : activationUrl,
      delivery: 'QUEUED',
    };
  }
}
