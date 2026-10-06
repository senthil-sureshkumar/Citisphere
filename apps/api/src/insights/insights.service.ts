import { BadRequestException, Injectable } from '@nestjs/common';
import { resolveOrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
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

  private range(input: WorkforceAnalyticsRangeDto) {
    const now = new Date();
    const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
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

  private performanceTrend(rows: Array<{ completedAt: Date | null; rating: number | null }>) {
    const byDay = new Map<string, DailyPerformance & { ratingTotal: number }>();
    for (const row of rows) {
      if (!row.completedAt) continue;
      const date = this.dateKey(row.completedAt);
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
    const selectedRange = this.range(input);
    const departmentId = access.kind === 'DEPARTMENT' ? access.departmentId : undefined;
    const employeeWhere = { organizationId: access.organizationId, ...(departmentId ? { departmentId } : {}) };
    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      select: { id: true, status: true, departmentId: true, teamId: true },
    });
    const employeeIds = employees.map((entry) => entry.id);
    const rangeWhere = { gte: selectedRange.from, lte: selectedRange.through };
    const [
      departments,
      teams,
      attendance,
      leave,
      engagementPulses,
      completedReviews,
      openings,
      applications,
      leavePending,
      goals,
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
      this.prisma.engagementPulse.findMany({
        where: {
          organizationId: access.organizationId,
          responses: { some: { createdAt: rangeWhere, ...(departmentId ? { departmentId } : {}) } },
        },
        select: {
          id: true,
          title: true,
          minimumResponses: true,
          responses: {
            where: { createdAt: rangeWhere, ...(departmentId ? { departmentId } : {}) },
            select: { score: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      }),
      this.prisma.performanceReview.findMany({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: 'COMPLETE',
          completedAt: rangeWhere,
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
      this.prisma.jobApplication.count({
        where: {
          organizationId: access.organizationId,
          stage: { notIn: ['HIRED', 'REJECTED'] },
          ...(departmentId ? { jobOpening: { departmentId } } : {}),
        },
      }),
      this.prisma.leaveRequest.count({
        where: { organizationId: access.organizationId, employeeId: { in: employeeIds }, status: 'PENDING' },
      }),
      this.prisma.performanceGoal.aggregate({
        where: { organizationId: access.organizationId, employeeId: { in: employeeIds }, status: 'ACTIVE' },
        _avg: { progress: true },
        _count: { _all: true },
      }),
      this.prisma.performanceReview.count({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: { not: 'COMPLETE' },
          dueDate: { lt: new Date() },
        },
      }),
      this.prisma.payrollItem.aggregate({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          run: { status: { in: ['APPROVED', 'PAID'] } },
        },
        _sum: { netPay: true },
        _count: { _all: true },
      }),
      departmentId
        ? Promise.resolve([])
        : this.prisma.auditLog.findMany({
            where: { organizationId: access.organizationId },
            select: { id: true, action: true, resourceType: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 12,
          }),
    ]);

    const departmentCounts = new Map<string | null, number>();
    const teamCounts = new Map<string | null, number>();
    for (const employee of employees) {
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
        date: this.dateKey(pulse.responses[pulse.responses.length - 1]!.createdAt),
        responseCount: pulse.responses.length,
        averageScore: Number(
          (pulse.responses.reduce((total, response) => total + response.score, 0) / pulse.responses.length).toFixed(2),
        ),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const attendanceTrend = this.attendanceTrend(attendance);
    const leaveTrend = this.leaveTrend(leave);
    const performanceTrend = this.performanceTrend(completedReviews);
    const headcount = employees.length;
    const active = employees.filter((entry) => entry.status === 'ACTIVE').length;
    return {
      generatedAt: new Date().toISOString(),
      scope: departmentId
        ? (departments.find((entry) => entry.id === departmentId)?.name ?? 'Assigned department')
        : 'Whole organization',
      range: { from: this.dateKey(selectedRange.from), to: this.dateKey(selectedRange.to), days: selectedRange.days },
      metrics: {
        headcount,
        active,
        openRoles: openings,
        activeCandidates: applications,
        pendingLeave: leavePending,
        leaveRequestsInRange: leave.length,
        activeGoals: goals._count._all,
        averageGoalProgress: Math.round(goals._avg.progress ?? 0),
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
        headcount: 'Counts employee records currently stored inside the authorized organization or department scope.',
        attendance: 'Groups stored attendance entries by work date; completed means a check-out timestamp exists.',
        leave: 'Groups stored leave requests by start date and sums their recorded approved or pending day values.',
        engagement:
          'Shows pulse averages only when scoped responses in the selected range meet that pulse anonymity threshold.',
        performance: 'Groups completed performance reviews by completion date; averages include rated reviews only.',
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
