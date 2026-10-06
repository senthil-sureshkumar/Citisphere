import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { resolveOrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import type { EmployeeWorkforceFact } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { WorkforceAnalyticsRangeDto } from './insights.dto';

type WorkforceFact = EmployeeWorkforceFact;
type HistoryAccess =
  | { kind: 'DEPARTMENT'; organizationId: string; departmentId: string }
  | { kind: 'ORGANIZATION'; organizationId: string };

@Injectable()
export class WorkforceHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  private dateKey(value: Date) {
    return value.toISOString().slice(0, 10);
  }

  private range(input: WorkforceAnalyticsRangeDto) {
    const now = new Date();
    const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const to = input.to ? new Date(`${input.to.slice(0, 10)}T00:00:00.000Z`) : defaultTo;
    const from = input.from ? new Date(`${input.from.slice(0, 10)}T00:00:00.000Z`) : new Date(to);
    if (!input.from) from.setUTCDate(from.getUTCDate() - 29);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
      throw new BadRequestException('The workforce history date range is invalid');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days > 366) throw new BadRequestException('Workforce history supports a maximum range of 366 days');
    const through = new Date(to);
    through.setUTCHours(23, 59, 59, 999);
    return { from, to, through, days };
  }

  private access(auth: AuthContext, departmentId?: string): HistoryAccess {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    if (!departmentId)
      return access.kind === 'DEPARTMENT'
        ? { kind: 'DEPARTMENT', organizationId: access.organizationId, departmentId: access.departmentId }
        : { kind: 'ORGANIZATION', organizationId: access.organizationId };
    if (access.kind === 'DEPARTMENT' && access.departmentId !== departmentId)
      throw new ForbiddenException('Department is outside the authorized scope');
    return { kind: 'DEPARTMENT', organizationId: access.organizationId, departmentId };
  }

  private async scopedFacts(access: HistoryAccess, through: Date) {
    let employeeIds: string[] | undefined;
    if (access.kind === 'DEPARTMENT') {
      const relevant = await this.prisma.employeeWorkforceFact.findMany({
        where: {
          organizationId: access.organizationId,
          effectiveAt: { lte: through },
          OR: [{ departmentId: access.departmentId }, { previousDepartmentId: access.departmentId }],
        },
        select: { employeeId: true },
        distinct: ['employeeId'],
      });
      employeeIds = relevant.map((entry) => entry.employeeId);
    }
    const facts = await this.prisma.employeeWorkforceFact.findMany({
      where: {
        organizationId: access.organizationId,
        effectiveAt: { lte: through },
        ...(employeeIds ? { employeeId: { in: employeeIds } } : {}),
      },
      orderBy: [{ employeeId: 'asc' }, { effectiveAt: 'asc' }, { createdAt: 'asc' }],
    });
    return { access, facts };
  }

  private coverage(facts: WorkforceFact[], requestedFrom: Date) {
    const baselines = facts.filter((fact) => fact.eventType === 'BASELINE').map((fact) => fact.effectiveAt.getTime());
    const firstKnown = facts.length ? Math.min(...facts.map((fact) => fact.effectiveAt.getTime())) : null;
    const completeFrom = baselines.length ? Math.max(...baselines) : firstKnown;
    if (completeFrom === null) return { coverageFrom: null, from: requestedFrom, complete: true };
    const coverageDate = new Date(completeFrom);
    coverageDate.setUTCHours(0, 0, 0, 0);
    return {
      coverageFrom: this.dateKey(coverageDate),
      from: requestedFrom < coverageDate ? coverageDate : requestedFrom,
      complete: requestedFrom >= coverageDate,
    };
  }

  private responseMeta(
    access: HistoryAccess,
    requested: ReturnType<WorkforceHistoryService['range']>,
    coverage: ReturnType<WorkforceHistoryService['coverage']>,
    actualFrom = coverage.from,
  ) {
    return {
      scope: access.kind === 'DEPARTMENT' ? 'DEPARTMENT' : 'ORGANIZATION',
      departmentId: access.kind === 'DEPARTMENT' ? access.departmentId : null,
      range: {
        requestedFrom: this.dateKey(requested.from),
        from: this.dateKey(actualFrom),
        to: this.dateKey(requested.to),
        coverageFrom: coverage.coverageFrom,
        complete: coverage.complete,
      },
    };
  }

  private factsByEmployee(facts: WorkforceFact[]) {
    const grouped = new Map<string, WorkforceFact[]>();
    for (const fact of facts) grouped.set(fact.employeeId, [...(grouped.get(fact.employeeId) ?? []), fact]);
    return grouped;
  }

  private async headcountForAccess(access: HistoryAccess, input: WorkforceAnalyticsRangeDto) {
    const requested = this.range(input);
    const { facts } = await this.scopedFacts(access, requested.through);
    const coverage = this.coverage(facts, requested.from);
    const grouped = this.factsByEmployee(facts);
    const points: Array<{ date: string; headcount: number; inactive: number }> = [];
    for (const day = new Date(coverage.from); day <= requested.to; day.setUTCDate(day.getUTCDate() + 1)) {
      const through = new Date(day);
      through.setUTCHours(23, 59, 59, 999);
      let headcount = 0;
      let inactive = 0;
      for (const employeeFacts of grouped.values()) {
        const state = [...employeeFacts]
          .reverse()
          .find((fact) => fact.effectiveAt <= through && fact.active !== null);
        if (!state || (access.kind === 'DEPARTMENT' && state.departmentId !== access.departmentId)) continue;
        if (state.active) headcount += 1;
        else inactive += 1;
      }
      points.push({ date: this.dateKey(day), headcount, inactive });
    }
    return {
      ...this.responseMeta(access, requested, coverage),
      points,
      methodology:
        'Daily headcount is the number of employees whose latest effective-dated fact by the end of that date is active and inside the authorized scope.',
    };
  }

  async headcount(auth: AuthContext, input: WorkforceAnalyticsRangeDto = {}) {
    return this.headcountForAccess(this.access(auth), input);
  }

  async headcountForDepartment(auth: AuthContext, departmentId: string, input: WorkforceAnalyticsRangeDto = {}) {
    return this.headcountForAccess(this.access(auth, departmentId), input);
  }

  async joinsExits(auth: AuthContext, input: WorkforceAnalyticsRangeDto = {}) {
    const requested = this.range(input);
    const access = this.access(auth);
    const { facts } = await this.scopedFacts(access, requested.through);
    const coverage = this.coverage(facts, requested.from);
    const byDay = new Map<string, { date: string; joins: number; exits: number }>();
    for (const fact of facts) {
      if (fact.effectiveAt < requested.from || fact.effectiveAt > requested.through) continue;
      if (access.kind === 'DEPARTMENT' && fact.departmentId !== access.departmentId) continue;
      if (fact.eventType !== 'EMPLOYMENT_START' && fact.eventType !== 'EMPLOYMENT_END') continue;
      const date = this.dateKey(fact.effectiveAt);
      const point = byDay.get(date) ?? { date, joins: 0, exits: 0 };
      if (fact.eventType === 'EMPLOYMENT_START') point.joins += 1;
      if (fact.eventType === 'EMPLOYMENT_END') point.exits += 1;
      byDay.set(date, point);
    }
    return {
      ...this.responseMeta(access, requested, coverage, requested.from),
      points: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
      methodology:
        'Joins count recorded employment-start facts and exits count recorded employment-end facts at their effective dates.',
    };
  }

  async movements(auth: AuthContext, input: WorkforceAnalyticsRangeDto = {}) {
    const requested = this.range(input);
    const access = this.access(auth);
    const { facts } = await this.scopedFacts(access, requested.through);
    const coverage = this.coverage(facts, requested.from);
    const byDay = new Map<
      string,
      { date: string; departmentMoves: number; teamMoves: number; inbound: number; outbound: number }
    >();
    for (const fact of facts) {
      if (fact.effectiveAt < requested.from || fact.effectiveAt > requested.through) continue;
      if (fact.eventType !== 'ASSIGNMENT_CHANGE') continue;
      const departmentMoved = fact.previousDepartmentId !== fact.departmentId;
      const teamMoved = fact.previousTeamId !== fact.teamId;
      const relevant =
        access.kind !== 'DEPARTMENT' ||
        fact.departmentId === access.departmentId ||
        fact.previousDepartmentId === access.departmentId;
      if (!relevant || (!departmentMoved && !teamMoved)) continue;
      const date = this.dateKey(fact.effectiveAt);
      const point = byDay.get(date) ?? { date, departmentMoves: 0, teamMoves: 0, inbound: 0, outbound: 0 };
      if (departmentMoved) point.departmentMoves += 1;
      if (teamMoved) point.teamMoves += 1;
      if (
        access.kind === 'DEPARTMENT' &&
        departmentMoved &&
        fact.departmentId === access.departmentId &&
        fact.previousDepartmentId !== access.departmentId
      )
        point.inbound += 1;
      if (
        access.kind === 'DEPARTMENT' &&
        departmentMoved &&
        fact.previousDepartmentId === access.departmentId &&
        fact.departmentId !== access.departmentId
      )
        point.outbound += 1;
      byDay.set(date, point);
    }
    return {
      ...this.responseMeta(access, requested, coverage, requested.from),
      points: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
      methodology:
        'Movements count recorded department or team state changes. Department-scoped results include only movements into, out of, or within the authorized department.',
    };
  }
}
