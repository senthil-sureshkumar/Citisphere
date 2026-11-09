import { BadRequestException, Injectable } from '@nestjs/common';
import { resolveOrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { isActiveWorkforceStatus } from './workforce-history.fact';
import type { WorkforceAnalyticsRangeDto } from './insights.dto';

type DailyAttendance = { date: string; records: number; completed: number };
type DailyLeave = { date: string; requests: number; approvedDays: number; pendingDays: number };
type DailyPerformance = { date: string; completedReviews: number; ratedReviews: number; averageRating: number | null };

@Injectable()
export class InsightsService {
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
    const target = {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: endOfDay ? 23 : 0,
      minute: endOfDay ? 59 : 0,
      second: endOfDay ? 59 : 0,
    };
    let timestamp = Date.UTC(
      target.year,
      target.month - 1,
      target.day,
      target.hour,
      target.minute,
      target.second,
      endOfDay ? 999 : 0,
    );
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
      const wanted = Date.UTC(
        target.year,
        target.month - 1,
        target.day,
        target.hour,
        target.minute,
        target.second,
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

  private range(input: WorkforceAnalyticsRangeDto, organizationToday: Date) {
    const defaultTo = organizationToday;
    const to = input.to ? new Date(`${input.to.slice(0, 10)}T00:00:00.000Z`) : defaultTo;
    const from = input.from ? new Date(`${input.from.slice(0, 10)}T00:00:00.000Z`) : new Date(to);
    if (!input.from) from.setUTCDate(from.getUTCDate() - 29);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
      throw new BadRequestException('The workforce analytics date range is invalid');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days > 366) throw new BadRequestException('Workforce analytics supports a maximum range of 366 days');
    const through = new Date(to);
    through.setUTCHours(23, 59, 59, 999);
    return { from, to, through, days };
  }

  private attendanceTrend(rows: Array<{ workDate: Date; checkOutAt: Date | null }>) {
    const byDay = new Map<string, DailyAttendance>();
    for (const row of rows) {
      const date = this.dateKey(row.workDate);
      const point = byDay.get(date) ?? { date, records: 0, completed: 0 };
      point.records += 1;
      if (row.checkOutAt) point.completed += 1;
      byDay.set(date, point);
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  private leaveTrend(rows: Array<{ startDate: Date; days: unknown; status: string }>) {
    const byDay = new Map<string, DailyLeave>();
    for (const row of rows) {
      const date = this.dateKey(row.startDate);
      const point = byDay.get(date) ?? { date, requests: 0, approvedDays: 0, pendingDays: 0 };
      const days = Number(row.days);
      point.requests += 1;
      if (row.status === 'APPROVED') point.approvedDays += days;
      if (row.status === 'PENDING') point.pendingDays += days;
      byDay.set(date, point);
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  private performanceTrend(rows: Array<{ completedAt: Date | null; rating: number | null }>, timezone: string) {
    const byDay = new Map<string, DailyPerformance & { ratingTotal: number }>();
    for (const row of rows) {
      if (!row.completedAt) continue;
      const date = this.dateKeyInTimezone(row.completedAt, timezone);
      const point = byDay.get(date) ?? {
        date,
        completedReviews: 0,
        ratedReviews: 0,
        averageRating: null,
        ratingTotal: 0,
      };
      point.completedReviews += 1;
      if (row.rating !== null) {
        point.ratedReviews += 1;
        point.ratingTotal += row.rating;
        point.averageRating = Number((point.ratingTotal / point.ratedReviews).toFixed(2));
      }
      byDay.set(date, point);
    }
    return [...byDay.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ ratingTotal: _ratingTotal, ...point }) => point);
  }

  async summary(auth: AuthContext, input: WorkforceAnalyticsRangeDto = {}) {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    const organizationContext = await this.organizationWorkDate(access.organizationId);
    const organizationToday = organizationContext.date;
    const selectedRange = this.range(input, organizationToday);
    const departmentId = access.kind === 'DEPARTMENT' ? access.departmentId : undefined;
    const employeeWhere = { organizationId: access.organizationId, ...(departmentId ? { departmentId } : {}) };
    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      select: { id: true, status: true, departmentId: true, teamId: true },
    });
    const employeeIds = employees.map((entry) => entry.id);
    const rangeWhere = { gte: selectedRange.from, lte: selectedRange.through };
    const instantRangeWhere = {
      gte: this.instantAtOrganizationBoundary(selectedRange.from, organizationContext.timezone),
      lte: this.instantAtOrganizationBoundary(selectedRange.to, organizationContext.timezone, true),
    };
    const [
      departments,
      teams,
      attendance,
      leave,
      engagementPulses,
      completedReviews,
      openings,
      applicationCandidates,
      leavePending,
      goalRows,
      overdueReviews,
      payroll,
      audit,
    ] = await Promise.all([
      this.prisma.department.findMany({
        where: { organizationId: access.organizationId, ...(departmentId ? { id: departmentId } : {}) },
        select: { id: true, name: true },
      }),
      this.prisma.team.findMany({
        where: { organizationId: access.organizationId, ...(departmentId ? { departmentId } : {}) },
        select: { id: true, name: true, departmentId: true },
      }),
      this.prisma.attendanceEntry.findMany({
        where: { organizationId: access.organizationId, employeeId: { in: employeeIds }, workDate: rangeWhere },
        select: { workDate: true, checkOutAt: true },
        orderBy: { workDate: 'asc' },
      }),
      this.prisma.leaveRequest.findMany({
        where: { organizationId: access.organizationId, employeeId: { in: employeeIds }, startDate: rangeWhere },
        select: { startDate: true, days: true, status: true },
        orderBy: { startDate: 'asc' },
      }),
      // The selected range chooses whole pulses by close date and never slices responses. A slice would let a
      // viewer compare two aggregates differing by one person. A pulse is reported only once its response set is
      // final, because polling an open pulse reveals each new response the same way.
      this.prisma.engagementPulse.findMany({
        where: {
          organizationId: access.organizationId,
          status: { in: ['OPEN', 'CLOSED'] },
          closesAt: {
            gte: instantRangeWhere.gte,
            lte: new Date(Math.min(instantRangeWhere.lte.getTime(), Date.now())),
          },
          responses: { some: departmentId ? { departmentId } : {} },
        },
        select: {
          id: true,
          title: true,
          closesAt: true,
          minimumResponses: true,
          responses: {
            where: departmentId ? { departmentId } : {},
            select: { score: true },
          },
        },
      }),
      this.prisma.performanceReview.findMany({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: 'COMPLETE',
          completedAt: instantRangeWhere,
        },
        select: { completedAt: true, rating: true },
        orderBy: { completedAt: 'asc' },
      }),
      this.prisma.jobOpening.count({
        where: {
          organizationId: access.organizationId,
          status: 'OPEN',
          ...(departmentId ? { departmentId } : {}),
        },
      }),
      this.prisma.jobApplication.findMany({
        where: {
          organizationId: access.organizationId,
          stage: { notIn: ['HIRED', 'REJECTED'] },
          jobOpening: { status: 'OPEN', ...(departmentId ? { departmentId } : {}) },
        },
        select: { candidateId: true },
        distinct: ['candidateId'],
      }),
      this.prisma.leaveRequest.count({
        where: { organizationId: access.organizationId, employeeId: { in: employeeIds }, status: 'PENDING' },
      }),
      this.prisma.performanceGoal.findMany({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: { not: 'CANCELED' },
        },
        select: { progress: true, status: true, targetDate: true },
      }),
      this.prisma.performanceReview.count({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: { not: 'COMPLETE' },
          dueDate: { lt: organizationToday },
        },
      }),
      access.role === 'HR'
        ? this.prisma.payrollItem.aggregate({
            where: {
              organizationId: access.organizationId,
              employeeId: { in: employeeIds },
              run: { status: { in: ['APPROVED', 'PAID'] } },
            },
            _sum: { netPay: true },
            _count: { _all: true },
          })
        : Promise.resolve({ _sum: { netPay: null }, _count: { _all: 0 } }),
      departmentId
        ? Promise.resolve([])
        : this.prisma.auditLog.findMany({
            where: { organizationId: access.organizationId },
            select: { id: true, action: true, resourceType: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 12,
          }),
    ]);

    const activeEmployees = employees.filter((employee) => isActiveWorkforceStatus(employee.status));
    const departmentCounts = new Map<string | null, number>();
    const teamCounts = new Map<string | null, number>();
    for (const employee of activeEmployees) {
      departmentCounts.set(employee.departmentId, (departmentCounts.get(employee.departmentId) ?? 0) + 1);
      teamCounts.set(employee.teamId, (teamCounts.get(employee.teamId) ?? 0) + 1);
    }
    const departmentBreakdown: Array<{ id: string | null; name: string; count: number }> = departments
      .map((department) => ({
        id: department.id,
        name: department.name,
        count: departmentCounts.get(department.id) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const unassignedDepartmentCount = departmentCounts.get(null) ?? 0;
    if (unassignedDepartmentCount)
      departmentBreakdown.push({ id: null, name: 'Unassigned', count: unassignedDepartmentCount });
    const teamBreakdown: Array<{ id: string | null; name: string; departmentId: string | null; count: number }> = teams
      .map((team) => ({
        id: team.id,
        name: team.name,
        departmentId: team.departmentId,
        count: teamCounts.get(team.id) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const unassignedTeamCount = teamCounts.get(null) ?? 0;
    if (unassignedTeamCount)
      teamBreakdown.push({
        id: null,
        name: 'Unassigned',
        departmentId: departmentId ?? null,
        count: unassignedTeamCount,
      });

    const engagementTrend = engagementPulses
      .filter((pulse) => pulse.responses.length >= pulse.minimumResponses)
      .map((pulse) => ({
        pulseId: pulse.id,
        title: pulse.title,
        date: this.dateKeyInTimezone(pulse.closesAt, organizationContext.timezone),
        responseCount: pulse.responses.length,
        averageScore: Number(
          (pulse.responses.reduce((total, response) => total + response.score, 0) / pulse.responses.length).toFixed(2),
        ),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const attendanceTrend = this.attendanceTrend(attendance);
    const leaveTrend = this.leaveTrend(leave);
    const performanceTrend = this.performanceTrend(completedReviews, organizationContext.timezone);
    const headcount = employees.length;
    const active = activeEmployees.length;
    const goalStates = { NOT_STARTED: 0, IN_PROGRESS: 0, AT_RISK: 0, COMPLETED: 0 };
    for (const goal of goalRows) {
      const status =
        goal.progress >= 100
          ? 'COMPLETED'
          : goal.targetDate < organizationToday
            ? 'AT_RISK'
            : goal.progress <= 0
              ? 'NOT_STARTED'
              : 'IN_PROGRESS';
      goalStates[status] += 1;
    }
    const unfinishedGoals = goalRows.filter((goal) => goal.progress < 100);
    const averageGoalProgress = unfinishedGoals.length
      ? Math.round(unfinishedGoals.reduce((total, goal) => total + goal.progress, 0) / unfinishedGoals.length)
      : 0;
    return {
      generatedAt: new Date().toISOString(),
      timezone: organizationContext.timezone,
      scope: departmentId
        ? (departments.find((entry) => entry.id === departmentId)?.name ?? 'Assigned department')
        : 'Whole organization',
      range: { from: this.dateKey(selectedRange.from), to: this.dateKey(selectedRange.to), days: selectedRange.days },
      metrics: {
        headcount,
        active,
        openRoles: openings,
        activeCandidates: applicationCandidates.length,
        pendingLeave: leavePending,
        leaveRequestsInRange: leave.length,
        activeGoals: unfinishedGoals.length,
        goalsNotStarted: goalStates.NOT_STARTED,
        goalsInProgress: goalStates.IN_PROGRESS,
        goalsAtRisk: goalStates.AT_RISK,
        goalsCompleted: goalStates.COMPLETED,
        averageGoalProgress,
        overdueReviews,
        completedReviewsInRange: completedReviews.length,
        attendanceRecordsInRange: attendance.length,
        engagementResponsesInRange: engagementTrend.reduce((total, point) => total + point.responseCount, 0),
        payrollNet: Number(payroll._sum.netPay ?? 0),
        payrollRecords: payroll._count._all,
      },
      departments: departmentBreakdown,
      teams: teamBreakdown,
      trends: {
        attendance: attendanceTrend,
        leave: leaveTrend,
        engagement: engagementTrend,
        performance: performanceTrend,
      },
      methodology: {
        headcount:
          'Employee records counts every stored employment record in scope, including future starters and leavers. Headcount is the active workforce: ACTIVE and LEAVE OF ABSENCE records only, and department/team distributions use the same definition.',
        attendance: 'Groups stored attendance entries by work date; completed means a check-out timestamp exists.',
        leave: 'Groups stored leave requests by start date and sums their recorded approved or pending day values.',
        engagement:
          'Shows a pulse average on its close date, only after the pulse has closed, using all of its responses in scope and only when they meet its anonymity threshold. Pulses still collecting responses are not shown.',
        performance:
          'Goal states derive from persisted progress and due dates; goal progress averages unfinished goals. Review trends use completed reviews and average only persisted ratings.',
        recruitment:
          'Open roles count open job openings. Active candidates count distinct candidates with a non-final application and expose no candidate identity.',
      },
      audit,
    };
  }

  async csv(auth: AuthContext, input: WorkforceAnalyticsRangeDto = {}) {
    const data = await this.summary(auth, input);
    const rows = [
      ['Metric', 'Value'],
      ...Object.entries(data.metrics).map(([key, value]) => [key, String(value)]),
      [],
      ['Department', 'Headcount'],
      ...data.departments.map((entry) => [entry.name, String(entry.count)]),
      [],
      ['Team', 'Headcount'],
      ...data.teams.map((entry) => [entry.name, String(entry.count)]),
    ];
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
    return rows.map((row) => row.map(escape).join(',')).join('\r\n');
  }
}
