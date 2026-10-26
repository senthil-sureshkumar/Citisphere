import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { resolveOrganizationalAccess, type OrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import { WorkforcePlanApprovalState, WorkforcePlanStatus, WorkforceScenarioStatus } from '../generated/prisma/enums';
import type { Prisma } from '../generated/prisma/client';
import { WorkforceHistoryService } from '../insights/workforce-history.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateWorkforcePlanDto, UpdateWorkforcePlanDto } from './workforce-plans.dto';

type ScenarioResult = {
  baselineHeadcount: number;
  workforceTarget: number;
  workforceGap: number;
  departmentImpact:
    | {
        allocation: 'SCOPED';
        departmentId: string;
        departmentName: string;
        baselineHeadcount: number;
        target: number;
        gap: number;
      }
    | { allocation: 'UNALLOCATED'; explanation: string };
};

@Injectable()
export class WorkforcePlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly history: WorkforceHistoryService,
  ) {}

  private access(auth: AuthContext) {
    return resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
  }

  private decisionAccess(auth: AuthContext) {
    return resolveOrganizationalAccess(auth, ['EXECUTIVE']);
  }

  private scopeWhere(access: OrganizationalAccess) {
    return {
      organizationId: access.organizationId,
      ...(access.kind === 'DEPARTMENT' ? { departmentId: access.departmentId } : {}),
    };
  }

  private date(value: string) {
    return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  }

  private dateKey(value: Date) {
    return value.toISOString().slice(0, 10);
  }

  private planningPeriod(startValue: string, endValue: string) {
    const start = this.date(startValue);
    const end = this.date(endValue);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end)
      throw new BadRequestException('Workforce planning period is invalid');
    const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (days > 3_653) throw new BadRequestException('Workforce planning period cannot exceed 10 years');
    return { start, end };
  }

  private async department(
    access: OrganizationalAccess,
    requestedDepartmentId?: string | null,
  ): Promise<{ id: string; name: string } | null> {
    const departmentId = access.kind === 'DEPARTMENT' ? access.departmentId : requestedDepartmentId || null;
    if (access.kind === 'DEPARTMENT' && requestedDepartmentId && requestedDepartmentId !== access.departmentId)
      throw new NotFoundException('Department not found');
    if (!departmentId) return null;
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, organizationId: access.organizationId },
      select: { id: true, name: true },
    });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  private async owner(access: OrganizationalAccess, requestedOwnerId: string | undefined, fallbackUserId: string) {
    const ownerId = requestedOwnerId || fallbackUserId;
    if (access.kind === 'DEPARTMENT' && ownerId !== fallbackUserId) throw new NotFoundException('Plan owner not found');
    const owner = await this.prisma.user.findFirst({
      where: { id: ownerId, organizationId: access.organizationId, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
    if (!owner) throw new NotFoundException('Plan owner not found');
    return owner;
  }

  private async directBaseline(
    auth: AuthContext,
    department: { id: string; name: string } | null,
    baselineValue: string,
  ) {
    const baselineDate = this.date(baselineValue);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (Number.isNaN(baselineDate.getTime()) || baselineDate > today)
      throw new BadRequestException('Workforce plan baseline must be a recorded date, not a future date');
    const date = this.dateKey(baselineDate);
    const headcount = department
      ? await this.history.headcountForDepartment(auth, department.id, { from: date, to: date })
      : await this.history.headcount(auth, { from: date, to: date });
    if (!headcount.range.complete)
      throw new BadRequestException(
        `Workforce plan baseline is not covered by history; reliable history begins ${headcount.range.coverageFrom}`,
      );
    const point = headcount.points.at(-1);
    if (!point || point.date !== date)
      throw new BadRequestException('No reliable workforce baseline exists for the selected date');
    const [openHiringTarget, relatedInsights] = await Promise.all([
      this.prisma.jobOpening.count({
        where: {
          organizationId: auth.organizationId,
          status: 'OPEN',
          ...(department ? { departmentId: department.id } : {}),
        },
      }),
      this.prisma.workforceInsight.findMany({
        where: {
          organizationId: auth.organizationId,
          status: 'OPEN',
          ...(department ? { departmentId: department.id } : {}),
        },
        select: { id: true, type: true, severity: true },
      }),
    ]);
    return {
      baselineDate,
      currentHeadcount: point.headcount,
      snapshot: {
        source: 'WORKFORCE_HISTORY',
        date,
        headcount: point.headcount,
        inactive: point.inactive,
        historyComplete: headcount.range.complete,
        historyCoverageFrom: headcount.range.coverageFrom,
        department: department ? { id: department.id, name: department.name } : null,
        openHiringTarget,
        relatedInsights,
      },
    };
  }

  async options(auth: AuthContext) {
    const access = this.access(auth);
    const [departments, scenarios, owners] = await Promise.all([
      this.prisma.department.findMany({
        where: {
          organizationId: access.organizationId,
          ...(access.kind === 'DEPARTMENT' ? { id: access.departmentId } : {}),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.workforceScenario.findMany({
        where: {
          ...this.scopeWhere(access),
          isLatest: true,
          status: WorkforceScenarioStatus.READY,
        },
        select: {
          id: true,
          name: true,
          version: true,
          departmentId: true,
          baselineTo: true,
          result: true,
          department: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.user.findMany({
        where: {
          organizationId: access.organizationId,
          status: 'ACTIVE',
          ...(access.kind === 'DEPARTMENT' ? { id: auth.userId } : {}),
        },
        select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } },
        orderBy: { email: 'asc' },
      }),
    ]);
    return { scope: access.kind, departments, scenarios, owners };
  }

  async list(auth: AuthContext) {
    const access = this.access(auth);
    return this.prisma.workforcePlan.findMany({
      where: this.scopeWhere(access),
      include: {
        department: { select: { id: true, name: true } },
        owner: { select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } } },
        selectedScenario: { select: { id: true, name: true, version: true } },
        recruitmentDemand: {
          select: {
            id: true,
            requiredHeadcount: true,
            status: true,
            createdAt: true,
            jobOpening: { select: { id: true, title: true, headcount: true, status: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  private async scopedPlan(access: OrganizationalAccess, id: string) {
    const plan = await this.prisma.workforcePlan.findFirst({
      where: { id, ...this.scopeWhere(access) },
      include: {
        department: { select: { id: true, name: true } },
        owner: { select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } } },
        selectedScenario: { select: { id: true, name: true, version: true, status: true } },
        decisionBy: { select: { id: true, email: true } },
        recruitmentDemand: {
          select: {
            id: true,
            requiredHeadcount: true,
            status: true,
            createdAt: true,
            jobOpening: { select: { id: true, title: true, headcount: true, status: true } },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException('Workforce plan not found');
    return plan;
  }

  async view(auth: AuthContext, id: string) {
    const access = this.access(auth);
    const plan = await this.scopedPlan(access, id);
    const auditHistory = await this.prisma.auditLog.findMany({
      where: { organizationId: access.organizationId, resourceType: 'WorkforcePlan', resourceId: id },
      include: { actor: { select: { email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return { ...plan, auditHistory };
  }

  async create(auth: AuthContext, input: CreateWorkforcePlanDto) {
    const access = this.access(auth);
    const period = this.planningPeriod(input.planningPeriodStart, input.planningPeriodEnd);
    const planOwner = await this.owner(access, input.ownerUserId, auth.userId);
    let selectedScenario: {
      id: string;
      departmentId: string | null;
      baselineTo: Date;
      baselineSnapshot: unknown;
      result: unknown;
      name: string;
      version: number;
      status: WorkforceScenarioStatus;
      isLatest: boolean;
    } | null = null;
    if (input.selectedScenarioId) {
      selectedScenario = await this.prisma.workforceScenario.findFirst({
        where: { id: input.selectedScenarioId, ...this.scopeWhere(access) },
        select: {
          id: true,
          departmentId: true,
          baselineTo: true,
          baselineSnapshot: true,
          result: true,
          name: true,
          version: true,
          status: true,
          isLatest: true,
        },
      });
      if (!selectedScenario) throw new NotFoundException('Scenario not found');
      if (!selectedScenario.isLatest || selectedScenario.status !== WorkforceScenarioStatus.READY)
        throw new BadRequestException('Only the latest READY scenario can be converted into a workforce plan');
      if (input.departmentId && input.departmentId !== selectedScenario.departmentId)
        throw new BadRequestException('Plan department must match the selected scenario scope');
      if (input.targetHeadcount !== undefined)
        throw new BadRequestException('Target headcount is derived from the selected scenario');
    }
    const department = await this.department(access, selectedScenario?.departmentId ?? input.departmentId);
    let baselineDate: Date;
    let currentHeadcount: number;
    let targetHeadcount: number;
    let baselineSnapshot: Prisma.InputJsonValue;
    let departmentAllocation: Prisma.InputJsonValue | undefined;
    if (selectedScenario) {
      const result = selectedScenario.result as ScenarioResult;
      baselineDate = selectedScenario.baselineTo;
      currentHeadcount = result.baselineHeadcount;
      targetHeadcount = result.workforceTarget;
      baselineSnapshot = {
        source: 'WORKFORCE_SCENARIO',
        scenarioId: selectedScenario.id,
        scenarioName: selectedScenario.name,
        scenarioVersion: selectedScenario.version,
        scenarioBaseline: selectedScenario.baselineSnapshot,
        scenarioResult: selectedScenario.result,
      } as Prisma.InputJsonValue;
      departmentAllocation =
        result.departmentImpact.allocation === 'SCOPED'
          ? (result.departmentImpact as Prisma.InputJsonObject)
          : undefined;
    } else {
      if (!input.baselineDate) throw new BadRequestException('A baseline date is required without a scenario');
      if (input.targetHeadcount === undefined)
        throw new BadRequestException('A target headcount is required without a scenario');
      const baseline = await this.directBaseline(auth, department, input.baselineDate);
      baselineDate = baseline.baselineDate;
      currentHeadcount = baseline.currentHeadcount;
      targetHeadcount = input.targetHeadcount;
      baselineSnapshot = baseline.snapshot as Prisma.InputJsonObject;
      departmentAllocation = department
        ? {
            departmentId: department.id,
            departmentName: department.name,
            currentHeadcount,
            targetHeadcount,
            gap: targetHeadcount - currentHeadcount,
          }
        : undefined;
    }
    if (baselineDate > period.start)
      throw new BadRequestException('Plan baseline date must be on or before the planning period start');
    const gap = targetHeadcount - currentHeadcount;
    return this.prisma.$transaction(async (transaction) => {
      const plan = await transaction.workforcePlan.create({
        data: {
          organizationId: access.organizationId,
          departmentId: department?.id ?? null,
          selectedScenarioId: selectedScenario?.id ?? null,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          planningPeriodStart: period.start,
          planningPeriodEnd: period.end,
          baselineDate,
          currentHeadcount,
          targetHeadcount,
          requiredChange: gap,
          workforceGap: gap,
          baselineSnapshot,
          ...(departmentAllocation ? { departmentAllocation } : {}),
          ownerUserId: planOwner.id,
          status: WorkforcePlanStatus.DRAFT,
          approvalState: WorkforcePlanApprovalState.NOT_SUBMITTED,
          createdByUserId: auth.userId,
        },
        include: {
          department: { select: { id: true, name: true } },
          selectedScenario: { select: { id: true, name: true, version: true } },
        },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action: 'WORKFORCE_PLAN_CREATED',
          resourceType: 'WorkforcePlan',
          resourceId: plan.id,
          metadata: {
            departmentId: plan.departmentId,
            selectedScenarioId: plan.selectedScenarioId,
            currentHeadcount,
            targetHeadcount,
            workforceGap: gap,
            ownerUserId: planOwner.id,
          },
        },
      });
      return plan;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateWorkforcePlanDto) {
    const access = this.access(auth);
    const current = await this.scopedPlan(access, id);
    if (current.status !== WorkforcePlanStatus.DRAFT && current.status !== WorkforcePlanStatus.REJECTED)
      throw new ConflictException('Only DRAFT or REJECTED plans can be updated');
    if (
      current.selectedScenarioId &&
      input.targetHeadcount !== undefined &&
      input.targetHeadcount !== current.targetHeadcount
    )
      throw new BadRequestException('Scenario-derived target headcount cannot be changed on the workforce plan');
    const start = input.planningPeriodStart ?? this.dateKey(current.planningPeriodStart);
    const end = input.planningPeriodEnd ?? this.dateKey(current.planningPeriodEnd);
    const period = this.planningPeriod(start, end);
    if (current.baselineDate > period.start)
      throw new BadRequestException('Plan baseline date must be on or before the planning period start');
    const planOwner = await this.owner(access, input.ownerUserId, current.ownerUserId);
    const targetHeadcount = input.targetHeadcount ?? current.targetHeadcount;
    const gap = targetHeadcount - current.currentHeadcount;
    const departmentAllocation: Prisma.InputJsonValue | undefined = current.department
      ? {
          departmentId: current.department.id,
          departmentName: current.department.name,
          currentHeadcount: current.currentHeadcount,
          targetHeadcount,
          gap,
        }
      : undefined;
    return this.prisma.$transaction(async (transaction) => {
      const plan = await transaction.workforcePlan.update({
        where: { id: current.id },
        data: {
          name: input.name?.trim() ?? current.name,
          description: input.description === undefined ? current.description : input.description.trim() || null,
          planningPeriodStart: period.start,
          planningPeriodEnd: period.end,
          targetHeadcount,
          requiredChange: gap,
          workforceGap: gap,
          ...(departmentAllocation ? { departmentAllocation } : {}),
          ownerUserId: planOwner.id,
          status: WorkforcePlanStatus.DRAFT,
          approvalState: WorkforcePlanApprovalState.NOT_SUBMITTED,
          decisionByUserId: null,
          decisionAt: null,
          decisionReason: null,
        },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action: 'WORKFORCE_PLAN_UPDATED',
          resourceType: 'WorkforcePlan',
          resourceId: current.id,
          metadata: {
            previousTargetHeadcount: current.targetHeadcount,
            targetHeadcount,
            previousWorkforceGap: current.workforceGap,
            workforceGap: gap,
            previousOwnerUserId: current.ownerUserId,
            ownerUserId: planOwner.id,
          },
        },
      });
      return plan;
    });
  }

  private async transition(
    auth: AuthContext,
    id: string,
    expectedStatus: WorkforcePlanStatus,
    status: WorkforcePlanStatus,
    approvalState: WorkforcePlanApprovalState,
    action: string,
    reason?: string,
  ) {
    const decision = status === WorkforcePlanStatus.APPROVED || status === WorkforcePlanStatus.REJECTED;
    const access = decision ? this.decisionAccess(auth) : this.access(auth);
    const current = await this.scopedPlan(access, id);
    if (current.status !== expectedStatus)
      throw new ConflictException(`Only ${expectedStatus} plans can move to ${status}`);
    return this.prisma.$transaction(async (transaction) => {
      const transitioned = await transaction.workforcePlan.updateMany({
        where: {
          id: current.id,
          organizationId: access.organizationId,
          status: expectedStatus,
        },
        data: {
          status,
          approvalState,
          decisionByUserId: decision ? auth.userId : null,
          decisionAt: decision ? new Date() : null,
          decisionReason: decision ? reason?.trim() || null : null,
        },
      });
      if (transitioned.count !== 1) throw new ConflictException(`Only ${expectedStatus} plans can move to ${status}`);
      const plan = await transaction.workforcePlan.findUniqueOrThrow({ where: { id: current.id } });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action,
          resourceType: 'WorkforcePlan',
          resourceId: current.id,
          reason: reason?.trim() || null,
          metadata: {
            previousStatus: current.status,
            status,
            previousApprovalState: current.approvalState,
            approvalState,
          },
        },
      });
      return plan;
    });
  }

  submit(auth: AuthContext, id: string) {
    return this.transition(
      auth,
      id,
      WorkforcePlanStatus.DRAFT,
      WorkforcePlanStatus.SUBMITTED,
      WorkforcePlanApprovalState.PENDING,
      'WORKFORCE_PLAN_SUBMITTED',
    );
  }

  approve(auth: AuthContext, id: string, reason: string) {
    return this.transition(
      auth,
      id,
      WorkforcePlanStatus.SUBMITTED,
      WorkforcePlanStatus.APPROVED,
      WorkforcePlanApprovalState.APPROVED,
      'WORKFORCE_PLAN_APPROVED',
      reason,
    );
  }

  reject(auth: AuthContext, id: string, reason: string) {
    return this.transition(
      auth,
      id,
      WorkforcePlanStatus.SUBMITTED,
      WorkforcePlanStatus.REJECTED,
      WorkforcePlanApprovalState.REJECTED,
      'WORKFORCE_PLAN_REJECTED',
      reason,
    );
  }

  async archive(auth: AuthContext, id: string, reason?: string) {
    const access = this.access(auth);
    const current = await this.scopedPlan(access, id);
    if (current.status === WorkforcePlanStatus.ARCHIVED)
      throw new ConflictException('Workforce plan is already archived');
    if (current.status === WorkforcePlanStatus.SUBMITTED)
      throw new ConflictException('Submitted workforce plans must be approved or rejected before archiving');
    return this.prisma.$transaction(async (transaction) => {
      const plan = await transaction.workforcePlan.update({
        where: { id: current.id },
        data: { status: WorkforcePlanStatus.ARCHIVED },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action: 'WORKFORCE_PLAN_ARCHIVED',
          resourceType: 'WorkforcePlan',
          resourceId: current.id,
          reason: reason?.trim() || null,
          metadata: { previousStatus: current.status, status: WorkforcePlanStatus.ARCHIVED },
        },
      });
      return plan;
    });
  }
}
