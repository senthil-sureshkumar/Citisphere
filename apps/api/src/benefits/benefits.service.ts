import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBenefitPlanDto, EnrollBenefitDto, UpdateBenefitPlanDto } from './benefits.dto';

@Injectable()
export class BenefitsService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
  }

  list(auth: AuthContext) {
    return this.prisma.benefitPlan.findMany({
      where: { organizationId: auth.organizationId, ...(this.isHr(auth) ? {} : { active: true }) },
      include: {
        enrollments: {
          where: this.isHr(auth) ? {} : { employeeId: auth.employeeId },
          include: { employee: { select: { id: true, firstName: true, lastName: true } } },
        },
        _count: { select: { enrollments: true } },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
  }

  async create(auth: AuthContext, input: CreateBenefitPlanDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const code = input.code.trim().toUpperCase();
    const existing = await this.prisma.benefitPlan.findUnique({
      where: { organizationId_code: { organizationId: auth.organizationId, code } },
    });
    if (existing) throw new ConflictException('A benefit plan with this code already exists');
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.benefitPlan.create({
        data: {
          organizationId: auth.organizationId,
          code,
          name: input.name.trim(),
          description: input.description.trim(),
          provider: input.provider.trim(),
          employeeContribution: input.employeeContribution,
          employerContribution: input.employerContribution,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'BENEFIT_PLAN_CREATED',
          resourceType: 'BenefitPlan',
          resourceId: plan.id,
        },
      });
      return plan;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateBenefitPlanDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const plan = await this.prisma.benefitPlan.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!plan) throw new NotFoundException('Benefit plan not found');
    const updated = await this.prisma.benefitPlan.update({ where: { id }, data: { active: input.active } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: input.active ? 'BENEFIT_PLAN_ACTIVATED' : 'BENEFIT_PLAN_DEACTIVATED',
        resourceType: 'BenefitPlan',
        resourceId: id,
      },
    });
    return updated;
  }

  async enroll(auth: AuthContext, input: EnrollBenefitDto) {
    const employeeId = input.employeeId ?? auth.employeeId;
    if (employeeId !== auth.employeeId && !this.isHr(auth))
      throw new ForbiddenException('Only HR can enroll another employee');
    const [plan, employee] = await Promise.all([
      this.prisma.benefitPlan.findFirst({
        where: { id: input.planId, organizationId: auth.organizationId, active: true },
      }),
      this.prisma.employee.findFirst({
        where: { id: employeeId, organizationId: auth.organizationId, status: { not: 'OFFBOARDED' } },
      }),
    ]);
    if (!plan) throw new NotFoundException('Active benefit plan not found');
    if (!employee) throw new NotFoundException('Employee not found');
    const enrollment = await this.prisma.benefitEnrollment.upsert({
      where: { organizationId_planId_employeeId: { organizationId: auth.organizationId, planId: plan.id, employeeId } },
      update: { status: 'ACTIVE' },
      create: { organizationId: auth.organizationId, planId: plan.id, employeeId },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'BENEFIT_ENROLLED',
        resourceType: 'BenefitEnrollment',
        resourceId: enrollment.id,
        metadata: { employeeId, planId: plan.id },
      },
    });
    return enrollment;
  }
}
