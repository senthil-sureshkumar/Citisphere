import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { resolveOrganizationalAccess, type OrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import { WorkforceScenarioStatus, WorkforceInsightType } from '../generated/prisma/enums';
import { WorkforceHistoryService } from '../insights/workforce-history.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateScenarioDto, UpdateScenarioDto } from './scenarios.dto';

type NormalizedAssumptions = {
  addEmployees: number;
  removeEmployees: number;
  departmentHeadcountTarget: number | null;
  hiringTargetAdjustment: number;
};

type ScenarioResult = {
  baselineHeadcount: number;
  scenarioHeadcount: number;
  headcountChange: number;
  workforceTarget: number;
  baselineWorkforceGap: number;
  workforceGap: number;
  baselineHiringTarget: number;
  scenarioHiringTarget: number;
  relatedHiringGap: {
    baseline: number;
    scenario: number;
    change: number;
    coveredOpenings: number;
    relatedInsightIds: string[];
  };
  departmentImpact:
    | {
        allocation: 'SCOPED';
        departmentId: string;
        departmentName: string;
        baselineHeadcount: number;
        scenarioHeadcount: number;
        change: number;
        target: number;
        gap: number;
      }
    | {
        allocation: 'UNALLOCATED';
        departmentId: null;
        departmentName: null;
        change: number;
        explanation: string;
      };
  explanation: string[];
  decisionNotice: string;
};

@Injectable()
export class ScenariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly history: WorkforceHistoryService,
  ) {}

  private access(auth: AuthContext) {
    return resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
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

  private validateRange(fromValue: string, toValue: string) {
    const from = this.date(fromValue);
    const to = this.date(toValue);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
      throw new BadRequestException('Scenario baseline range is invalid');
    if (to > today) throw new BadRequestException('Scenario baseline cannot use a future date');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days > 366) throw new BadRequestException('Scenario baseline supports a maximum range of 366 days');
    return { from, to, fromKey: this.dateKey(from), toKey: this.dateKey(to) };
  }

  private normalizeAssumptions(input: Partial<NormalizedAssumptions>): NormalizedAssumptions {
    if (!input || !Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('At least one supported scenario assumption is required');
    const normalized = {
      addEmployees: input.addEmployees ?? 0,
      removeEmployees: input.removeEmployees ?? 0,
      departmentHeadcountTarget: input.departmentHeadcountTarget ?? null,
      hiringTargetAdjustment: input.hiringTargetAdjustment ?? 0,
    };
    if (
      normalized.addEmployees === 0 &&
      normalized.removeEmployees === 0 &&
      normalized.departmentHeadcountTarget === null &&
      normalized.hiringTargetAdjustment === 0
    )
      throw new BadRequestException('At least one scenario assumption must change the recorded baseline or target');
    return normalized;
  }

  private requestedStatus(status?: WorkforceScenarioStatus) {
    if (status === WorkforceScenarioStatus.SUPERSEDED)
      throw new BadRequestException('SUPERSEDED status is managed by scenario versioning');
    return status ?? WorkforceScenarioStatus.DRAFT;
  }

  private async scenarioDepartment(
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

  private async calculate(
    auth: AuthContext,
    access: OrganizationalAccess,
    department: { id: string; name: string } | null,
    baselineFrom: string,
    baselineTo: string,
    assumptions: NormalizedAssumptions,
  ) {
    const range = this.validateRange(baselineFrom, baselineTo);
    if (assumptions.departmentHeadcountTarget !== null && !department)
      throw new BadRequestException('A department headcount target requires a department-scoped scenario');
    const headcount = department
      ? await this.history.headcountForDepartment(auth, department.id, { from: range.fromKey, to: range.toKey })
      : await this.history.headcount(auth, { from: range.fromKey, to: range.toKey });
    if (!headcount.range.complete)
      throw new BadRequestException(
        `Scenario baseline is not covered by workforce history; reliable history begins ${headcount.range.coverageFrom}`,
      );
    const baselinePoint = headcount.points.at(-1);
    if (!baselinePoint || baselinePoint.date !== range.toKey)
      throw new BadRequestException('No reliable workforce baseline exists for the selected date');

    const openings = await this.prisma.jobOpening.findMany({
      where: {
        organizationId: access.organizationId,
        status: 'OPEN',
        ...(department ? { departmentId: department.id } : {}),
      },
      select: {
        id: true,
        applications: {
          where: { stage: { notIn: ['HIRED', 'REJECTED'] } },
          select: { id: true },
        },
      },
    });
    const relatedInsights = await this.prisma.workforceInsight.findMany({
      where: {
        organizationId: access.organizationId,
        type: WorkforceInsightType.HIRING_GAP,
        status: 'OPEN',
        // Organization scenarios relate to the organization-level insight, which already counts every opening.
        departmentId: department ? department.id : null,
      },
      select: { id: true },
    });

    const baselineHeadcount = baselinePoint.headcount;
    const scenarioHeadcount = baselineHeadcount + assumptions.addEmployees - assumptions.removeEmployees;
    if (scenarioHeadcount < 0)
      throw new BadRequestException('Remove-employees assumption exceeds the available scenario headcount');
    const baselineHiringTarget = openings.length;
    const scenarioHiringTarget = baselineHiringTarget + assumptions.hiringTargetAdjustment;
    if (scenarioHiringTarget < 0)
      throw new BadRequestException('Hiring target adjustment would make the hiring target negative');
    const coveredOpenings = openings.filter((opening) => opening.applications.length > 0).length;
    const baselineHiringGap = Math.max(0, baselineHiringTarget - coveredOpenings);
    const scenarioHiringGap = Math.max(0, scenarioHiringTarget - coveredOpenings);
    const workforceTarget = assumptions.departmentHeadcountTarget ?? baselineHeadcount + scenarioHiringTarget;
    const baselineWorkforceGap = workforceTarget - baselineHeadcount;
    const workforceGap = workforceTarget - scenarioHeadcount;
    const headcountChange = scenarioHeadcount - baselineHeadcount;
    const result: ScenarioResult = {
      baselineHeadcount,
      scenarioHeadcount,
      headcountChange,
      workforceTarget,
      baselineWorkforceGap,
      workforceGap,
      baselineHiringTarget,
      scenarioHiringTarget,
      relatedHiringGap: {
        baseline: baselineHiringGap,
        scenario: scenarioHiringGap,
        change: scenarioHiringGap - baselineHiringGap,
        coveredOpenings,
        relatedInsightIds: relatedInsights.map((insight) => insight.id),
      },
      departmentImpact: department
        ? {
            allocation: 'SCOPED',
            departmentId: department.id,
            departmentName: department.name,
            baselineHeadcount,
            scenarioHeadcount,
            change: headcountChange,
            target: workforceTarget,
            gap: workforceGap,
          }
        : {
            allocation: 'UNALLOCATED',
            departmentId: null,
            departmentName: null,
            change: headcountChange,
            explanation:
              'Organization-level additions and removals are not allocated to departments because no allocation assumption was supplied.',
          },
      explanation: [
        `Scenario headcount is ${baselineHeadcount} baseline employees + ${assumptions.addEmployees} additions - ${assumptions.removeEmployees} removals = ${scenarioHeadcount}.`,
        assumptions.departmentHeadcountTarget !== null
          ? `Workforce gap is department target ${assumptions.departmentHeadcountTarget} - scenario headcount ${scenarioHeadcount} = ${workforceGap}.`
          : `Workforce gap is baseline headcount ${baselineHeadcount} + scenario hiring target ${scenarioHiringTarget} - scenario headcount ${scenarioHeadcount} = ${workforceGap}.`,
        `Hiring gap is scenario hiring target ${scenarioHiringTarget} - ${coveredOpenings} currently candidate-covered openings, floored at zero = ${scenarioHiringGap}.`,
      ],
      decisionNotice:
        'This deterministic comparison supports human planning. It does not forecast outcomes or make employment decisions.',
    };
    return {
      baseline: {
        from: range.fromKey,
        to: range.toKey,
        headcount: baselineHeadcount,
        historyComplete: headcount.range.complete,
        historyCoverageFrom: headcount.range.coverageFrom,
        openHiringTarget: baselineHiringTarget,
        coveredOpenings,
        hiringGap: baselineHiringGap,
        department: department ? { id: department.id, name: department.name } : null,
        relatedInsightIds: relatedInsights.map((insight) => insight.id),
      },
      result,
      range,
    };
  }

  async options(auth: AuthContext) {
    const access = this.access(auth);
    const departments = await this.prisma.department.findMany({
      where: {
        organizationId: access.organizationId,
        ...(access.kind === 'DEPARTMENT' ? { id: access.departmentId } : {}),
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    return {
      scope: access.kind,
      departments,
      supportedAssumptions: [
        'ADD_EMPLOYEES',
        'REMOVE_EMPLOYEES',
        'DEPARTMENT_HEADCOUNT_TARGET',
        'HIRING_TARGET_ADJUSTMENT',
      ],
    };
  }

  async list(auth: AuthContext) {
    const access = this.access(auth);
    return this.prisma.workforceScenario.findMany({
      where: { ...this.scopeWhere(access), isLatest: true },
      include: {
        department: { select: { id: true, name: true } },
        createdBy: { select: { id: true, email: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async view(auth: AuthContext, id: string) {
    const access = this.access(auth);
    const scenario = await this.prisma.workforceScenario.findFirst({
      where: { id, ...this.scopeWhere(access) },
      include: {
        department: { select: { id: true, name: true } },
        createdBy: { select: { id: true, email: true } },
      },
    });
    if (!scenario) throw new NotFoundException('Scenario not found');
    const versions = await this.prisma.workforceScenario.findMany({
      where: { organizationId: access.organizationId, groupId: scenario.groupId },
      select: { id: true, version: true, status: true, createdAt: true, createdByUserId: true, isLatest: true },
      orderBy: { version: 'desc' },
    });
    return { ...scenario, versions };
  }

  async create(auth: AuthContext, input: CreateScenarioDto) {
    const access = this.access(auth);
    const department = await this.scenarioDepartment(access, input.departmentId);
    const assumptions = this.normalizeAssumptions(input.assumptions);
    const calculated = await this.calculate(
      auth,
      access,
      department,
      input.baselineFrom,
      input.baselineTo,
      assumptions,
    );
    const groupId = randomUUID();
    return this.prisma.$transaction(async (transaction) => {
      const scenario = await transaction.workforceScenario.create({
        data: {
          organizationId: access.organizationId,
          departmentId: department?.id ?? null,
          groupId,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          baselineFrom: calculated.range.from,
          baselineTo: calculated.range.to,
          assumptions,
          baselineSnapshot: calculated.baseline,
          result: calculated.result,
          version: 1,
          status: this.requestedStatus(input.status),
          createdByUserId: auth.userId,
        },
        include: { department: { select: { id: true, name: true } } },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action: 'WORKFORCE_SCENARIO_CREATED',
          resourceType: 'WorkforceScenario',
          resourceId: scenario.id,
          metadata: { groupId, version: 1, departmentId: department?.id ?? null, status: scenario.status },
        },
      });
      return scenario;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateScenarioDto) {
    const access = this.access(auth);
    const current = await this.prisma.workforceScenario.findFirst({
      where: { id, ...this.scopeWhere(access) },
      include: { department: { select: { id: true, name: true } } },
    });
    if (!current) throw new NotFoundException('Scenario not found');
    if (!current.isLatest) throw new ConflictException('Only the latest scenario version can be updated');
    const previousAssumptions = current.assumptions as NormalizedAssumptions;
    const changedAssumptions = Object.fromEntries(
      Object.entries(input.assumptions ?? {}).filter(([, value]) => value !== undefined),
    ) as Partial<NormalizedAssumptions>;
    const assumptions = this.normalizeAssumptions({ ...previousAssumptions, ...changedAssumptions });
    const baselineFrom = input.baselineFrom ?? this.dateKey(current.baselineFrom);
    const baselineTo = input.baselineTo ?? this.dateKey(current.baselineTo);
    const calculated = await this.calculate(auth, access, current.department, baselineFrom, baselineTo, assumptions);
    const status = this.requestedStatus(input.status ?? (current.status === 'SUPERSEDED' ? undefined : current.status));
    return this.prisma.$transaction(async (transaction) => {
      const replaced = await transaction.workforceScenario.updateMany({
        where: { id: current.id, organizationId: access.organizationId, isLatest: true },
        data: { isLatest: false, status: WorkforceScenarioStatus.SUPERSEDED },
      });
      if (replaced.count !== 1) throw new ConflictException('Scenario was updated by another request');
      const scenario = await transaction.workforceScenario.create({
        data: {
          organizationId: access.organizationId,
          departmentId: current.departmentId,
          groupId: current.groupId,
          name: input.name?.trim() ?? current.name,
          description: input.description === undefined ? current.description : input.description.trim() || null,
          baselineFrom: calculated.range.from,
          baselineTo: calculated.range.to,
          assumptions,
          baselineSnapshot: calculated.baseline,
          result: calculated.result,
          version: current.version + 1,
          status,
          createdByUserId: auth.userId,
        },
        include: { department: { select: { id: true, name: true } } },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: access.organizationId,
          actorUserId: auth.userId,
          action: 'WORKFORCE_SCENARIO_VERSION_CREATED',
          resourceType: 'WorkforceScenario',
          resourceId: scenario.id,
          metadata: {
            groupId: current.groupId,
            previousScenarioId: current.id,
            previousVersion: current.version,
            version: scenario.version,
            departmentId: scenario.departmentId,
            status: scenario.status,
          },
        },
      });
      return scenario;
    });
  }

  async compare(auth: AuthContext, id: string, againstId?: string) {
    const access = this.access(auth);
    const scenario = await this.prisma.workforceScenario.findFirst({
      where: { id, ...this.scopeWhere(access) },
      include: { department: { select: { id: true, name: true } } },
    });
    if (!scenario) throw new NotFoundException('Scenario not found');
    const against = againstId
      ? await this.prisma.workforceScenario.findFirst({ where: { id: againstId, ...this.scopeWhere(access) } })
      : scenario.version > 1
        ? await this.prisma.workforceScenario.findFirst({
            where: {
              organizationId: access.organizationId,
              groupId: scenario.groupId,
              version: scenario.version - 1,
            },
          })
        : null;
    if (againstId && !against) throw new NotFoundException('Comparison scenario not found');
    const result = scenario.result as ScenarioResult;
    const againstResult = against?.result as ScenarioResult | undefined;
    return {
      scenario: {
        id: scenario.id,
        name: scenario.name,
        version: scenario.version,
        status: scenario.status,
        baseline: scenario.baselineSnapshot,
        result,
      },
      against: against
        ? {
            id: against.id,
            name: against.name,
            version: against.version,
            status: against.status,
            result: againstResult,
          }
        : { id: null, name: 'Recorded baseline', version: 0, status: 'BASELINE', result: null },
      difference: {
        headcount: result.scenarioHeadcount - (againstResult?.scenarioHeadcount ?? result.baselineHeadcount),
        workforceGap: result.workforceGap - (againstResult?.workforceGap ?? result.baselineWorkforceGap),
        hiringTarget:
          result.scenarioHiringTarget - (againstResult?.scenarioHiringTarget ?? result.baselineHiringTarget),
        hiringGap:
          result.relatedHiringGap.scenario -
          (againstResult?.relatedHiringGap.scenario ?? result.relatedHiringGap.baseline),
      },
      methodology:
        'Comparison uses persisted baseline and scenario snapshots. Positive workforce gap means the recorded target exceeds scenario headcount.',
      decisionNotice:
        'Scenario comparisons support human planning and do not make or recommend consequential employment decisions.',
    };
  }
}
