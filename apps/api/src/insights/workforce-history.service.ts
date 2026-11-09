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

  private dateKeyInTimezone(value: Date, timezone: string) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  }

  private instantAtOrganizationBoundary(date: Date, timezone: string, endOfDay = false) {
    const hour = endOfDay ? 23 : 0;
    const minute = endOfDay ? 59 : 0;
    const second = endOfDay ? 59 : 0;
    const wanted = Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      hour,
      minute,
      second,
      endOfDay ? 999 : 0,
    );
    let timestamp = wanted;
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = formatter.formatToParts(new Date(timestamp));
      const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
      const rendered = Date.UTC(
        part('year'),
        part('month') - 1,
        part('day'),
        part('hour'),
        part('minute'),
        part('second'),
        endOfDay ? 999 : 0,
      );
      timestamp += wanted - rendered;
    }
    return new Date(timestamp);
  }

  private async organizationWorkDate(organizationId: string, instant = new Date()) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    if (!organization) throw new BadRequestException('Organization not found');
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: organization.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(instant);
      const part = (type: Intl.DateTimeFormatPartTypes) =>
        Number(parts.find((datePart) => datePart.type === type)?.value);
      return {
        date: new Date(Date.UTC(part('year'), part('month') - 1, part('day'))),
        timezone: organization.timezone,
      };
    } catch {
      throw new BadRequestException('The organization timezone is not configured correctly');
    }
  }

  private async range(organizationId: string, input: WorkforceAnalyticsRangeDto) {
    const organizationContext = await this.organizationWorkDate(organizationId);
    const defaultTo = organizationContext.date;
    const to = input.to ? new Date(`${input.to.slice(0, 10)}T00:00:00.000Z`) : defaultTo!;
    const from = input.from ? new Date(`${input.from.slice(0, 10)}T00:00:00.000Z`) : new Date(to);
    if (!input.from) from.setUTCDate(from.getUTCDate() - 29);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
      throw new BadRequestException('The workforce history date range is invalid');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days > 366) throw new BadRequestException('Workforce history supports a maximum range of 366 days');
    const through = new Date(to);
    through.setUTCHours(23, 59, 59, 999);
    return {
      from,
      to,
      through,
      days,
      timezone: organizationContext.timezone,
      instantFrom: this.instantAtOrganizationBoundary(from, organizationContext.timezone),
      instantThrough: this.instantAtOrganizationBoundary(to, organizationContext.timezone, true),
    };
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
    // Coverage is a property of all recorded history, not of the facts up to the requested end date: a range
    // ending before history begins must report itself as uncovered instead of as a run of confirmed zeros.
    const coverageFacts = await this.prisma.employeeWorkforceFact.findMany({
      where: {
        organizationId: access.organizationId,
        ...(access.kind === 'DEPARTMENT'
          ? { OR: [{ departmentId: access.departmentId }, { previousDepartmentId: access.departmentId }] }
          : {}),
      },
      select: { eventType: true, effectiveAt: true, active: true },
    });
    return { access, facts, coverageFacts };
  }

  private coverage(
    facts: Pick<WorkforceFact, 'eventType' | 'effectiveAt' | 'active'>[],
    requestedFrom: Date,
    timezone: string,
  ) {
    let latestBaseline: number | null = null;
    let firstActive: number | null = null;
    for (const fact of facts) {
      const at = fact.effectiveAt.getTime();
      if (fact.eventType === 'BASELINE') latestBaseline = Math.max(latestBaseline ?? at, at);
      // Only a known active state proves the workforce existed; a backdated preboarding record does not.
      if (fact.active === true) firstActive = Math.min(firstActive ?? at, at);
    }
    const completeFrom = latestBaseline ?? firstActive;
    if (completeFrom === null) return { coverageFrom: null, from: requestedFrom, complete: false };
    const coverageDate = new Date(`${this.dateKeyInTimezone(new Date(completeFrom), timezone)}T00:00:00.000Z`);
    return {
      coverageFrom: this.dateKey(coverageDate),
      from: requestedFrom < coverageDate ? coverageDate : requestedFrom,
      complete: requestedFrom >= coverageDate,
    };
  }

  private responseMeta(
    access: HistoryAccess,
    requested: Awaited<ReturnType<WorkforceHistoryService['range']>>,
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
    const requested = await this.range(access.organizationId, input);
    const { facts, coverageFacts } = await this.scopedFacts(access, requested.instantThrough);
    const coverage = this.coverage(coverageFacts, requested.from, requested.timezone);
    const grouped = this.factsByEmployee(facts);
    const points: Array<{ date: string; headcount: number; inactive: number }> = [];
    for (
      const day = new Date(coverage.from);
      facts.length && day <= requested.to;
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      const through = this.instantAtOrganizationBoundary(day, requested.timezone, true);
      let headcount = 0;
      let inactive = 0;
      for (const employeeFacts of grouped.values()) {
        const state = [...employeeFacts].reverse().find((fact) => fact.effectiveAt <= through && fact.active !== null);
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
    const access = this.access(auth);
    const requested = await this.range(access.organizationId, input);
    const { facts, coverageFacts } = await this.scopedFacts(access, requested.instantThrough);
    const coverage = this.coverage(coverageFacts, requested.from, requested.timezone);
    const byDay = new Map<string, { date: string; joins: number; exits: number }>();
    for (const fact of facts) {
      if (fact.effectiveAt < requested.instantFrom || fact.effectiveAt > requested.instantThrough) continue;
      if (access.kind === 'DEPARTMENT' && fact.departmentId !== access.departmentId) continue;
      if (fact.eventType !== 'EMPLOYMENT_START' && fact.eventType !== 'EMPLOYMENT_END') continue;
      const date = this.dateKeyInTimezone(fact.effectiveAt, requested.timezone);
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
    const access = this.access(auth);
    const requested = await this.range(access.organizationId, input);
    const { facts, coverageFacts } = await this.scopedFacts(access, requested.instantThrough);
    const coverage = this.coverage(coverageFacts, requested.from, requested.timezone);
    const byDay = new Map<
      string,
      { date: string; departmentMoves: number; teamMoves: number; inbound: number; outbound: number }
    >();
    for (const fact of facts) {
      if (fact.effectiveAt < requested.instantFrom || fact.effectiveAt > requested.instantThrough) continue;
      if (fact.eventType !== 'ASSIGNMENT_CHANGE') continue;
      const departmentMoved = fact.previousDepartmentId !== fact.departmentId;
      const teamMoved = fact.previousTeamId !== fact.teamId;
      const relevant =
        access.kind !== 'DEPARTMENT' ||
        fact.departmentId === access.departmentId ||
        fact.previousDepartmentId === access.departmentId;
      if (!relevant || (!departmentMoved && !teamMoved)) continue;
      const date = this.dateKeyInTimezone(fact.effectiveAt, requested.timezone);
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
