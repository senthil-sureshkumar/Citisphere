import { BadRequestException, Injectable } from '@nestjs/common';
import { resolveOrganizationalAccess } from '../auth/organization-scope';
import type { AuthContext } from '../auth/auth.types';
import { WorkforceInsightSeverity, WorkforceInsightType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { WorkforceHistoryService } from './workforce-history.service';

type CandidateInsight = {
  type: WorkforceInsightType;
  severity: WorkforceInsightSeverity;
  explanation: string;
  evidence: {
    rule: string;
    window: { from: string; to: string };
    metrics: Record<string, number | string | boolean>;
    references: Array<{ type: string; id: string }>;
  };
};

@Injectable()
export class WorkforceInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly history: WorkforceHistoryService,
  ) {}

  private dateKey(value: Date) {
    return value.toISOString().slice(0, 10);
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

  private daysBefore(value: Date, days: number) {
    const result = new Date(value);
    result.setUTCDate(result.getUTCDate() - days);
    result.setUTCHours(0, 0, 0, 0);
    return result;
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

  private average(values: number[]) {
    return values.length ? Number((values.reduce((total, value) => total + value, 0) / values.length).toFixed(2)) : 0;
  }

  async evaluateAndList(auth: AuthContext) {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    const now = new Date();
    const organizationContext = await this.organizationWorkDate(access.organizationId, now);
    const organizationToday = organizationContext.date;
    const through = new Date(organizationToday);
    through.setUTCHours(23, 59, 59, 999);
    const sixtyDaysAgo = this.daysBefore(organizationToday, 59);
    const currentPeriodStart = this.daysBefore(organizationToday, 29);
    const reviewWindowStart = this.daysBefore(organizationToday, 89);
    const range = { from: this.dateKey(sixtyDaysAgo), to: this.dateKey(organizationToday) };
    const insightInstantRange = {
      gte: this.instantAtOrganizationBoundary(sixtyDaysAgo, organizationContext.timezone),
      lte: this.instantAtOrganizationBoundary(organizationToday, organizationContext.timezone, true),
    };
    const departmentId = access.kind === 'DEPARTMENT' ? access.departmentId : null;
    const employeeWhere = {
      organizationId: access.organizationId,
      ...(departmentId ? { departmentId } : {}),
    };

    const employees = await this.prisma.employee.findMany({ where: employeeWhere, select: { id: true } });
    const employeeIds = employees.map((employee) => employee.id);
    const [headcount, joinsExits, leave, pulses, reviews, openings] = await Promise.all([
      this.history.headcount(auth, range),
      this.history.joinsExits(auth, range),
      this.prisma.leaveRequest.findMany({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          status: 'APPROVED',
          startDate: { gte: sixtyDaysAgo, lte: through },
        },
        select: { id: true, startDate: true, days: true },
      }),
      this.prisma.engagementPulse.findMany({
        where: {
          organizationId: access.organizationId,
          status: 'CLOSED',
          closesAt: insightInstantRange,
          responses: { some: departmentId ? { departmentId } : {} },
        },
        select: {
          id: true,
          title: true,
          closesAt: true,
          minimumResponses: true,
          responses: {
            where: departmentId ? { departmentId } : {},
            select: { id: true, score: true },
          },
        },
        orderBy: { closesAt: 'asc' },
      }),
      this.prisma.performanceReview.findMany({
        where: {
          organizationId: access.organizationId,
          employeeId: { in: employeeIds },
          dueDate: { gte: reviewWindowStart, lte: through },
        },
        select: { id: true, status: true, dueDate: true },
      }),
      this.prisma.jobOpening.findMany({
        where: {
          organizationId: access.organizationId,
          status: 'OPEN',
          ...(departmentId ? { departmentId } : {}),
        },
        select: {
          id: true,
          title: true,
          applications: {
            where: { stage: { notIn: ['HIRED', 'REJECTED'] } },
            select: { id: true },
          },
        },
      }),
    ]);

    const candidates: CandidateInsight[] = [];
    const firstHeadcount = headcount.points[0];
    const lastHeadcount = headcount.points.at(-1);
    if (headcount.range.complete && firstHeadcount && lastHeadcount && firstHeadcount.headcount > 0) {
      const decline = firstHeadcount.headcount - lastHeadcount.headcount;
      const declineRate = Number(((decline / firstHeadcount.headcount) * 100).toFixed(1));
      if (decline >= 2 && declineRate >= 5) {
        candidates.push({
          type: WorkforceInsightType.HEADCOUNT_DECLINE,
          severity: declineRate >= 15 ? WorkforceInsightSeverity.HIGH : WorkforceInsightSeverity.MEDIUM,
          explanation: `Active headcount declined from ${firstHeadcount.headcount} to ${lastHeadcount.headcount} (${declineRate}%) between ${firstHeadcount.date} and ${lastHeadcount.date}. The rule opens when the decline is at least 2 people and 5%.`,
          evidence: {
            rule: 'End-of-period active headcount is at least 2 people and 5% below the start-of-period headcount.',
            window: range,
            metrics: {
              startingHeadcount: firstHeadcount.headcount,
              endingHeadcount: lastHeadcount.headcount,
              decline,
              declinePercent: declineRate,
              historyComplete: headcount.range.complete,
            },
            references: [],
          },
        });
      }
    }

    let previousExits = 0;
    let currentExits = 0;
    for (const point of joinsExits.points) {
      if (point.date >= this.dateKey(currentPeriodStart)) currentExits += point.exits;
      else previousExits += point.exits;
    }
    // Without complete history the comparison window is partly unknown, so an apparent rise is not evidence.
    if (
      joinsExits.range.complete &&
      currentExits >= 2 &&
      currentExits >= previousExits + 1 &&
      (previousExits === 0 || currentExits >= previousExits * 1.5)
    ) {
      candidates.push({
        type: WorkforceInsightType.INCREASING_EXITS,
        severity:
          currentExits >= 4 && (previousExits === 0 || currentExits >= previousExits * 2)
            ? WorkforceInsightSeverity.HIGH
            : WorkforceInsightSeverity.MEDIUM,
        explanation: `${currentExits} exits were recorded in the latest 30 days versus ${previousExits} in the preceding 30 days. The rule requires at least 2 recent exits, an increase of at least 1, and a 50% increase when a prior-period baseline exists.`,
        evidence: {
          rule: 'Latest 30-day exits are at least 2, exceed the prior period by at least 1, and are at least 50% higher when the prior period is non-zero.',
          window: range,
          metrics: { previous30DayExits: previousExits, latest30DayExits: currentExits },
          references: [],
        },
      });
    }

    const previousLeave = leave
      .filter((request) => request.startDate < currentPeriodStart)
      .reduce((total, request) => total + Number(request.days), 0);
    const currentLeave = leave
      .filter((request) => request.startDate >= currentPeriodStart)
      .reduce((total, request) => total + Number(request.days), 0);
    if (
      currentLeave >= 5 &&
      currentLeave >= previousLeave + 2 &&
      (previousLeave === 0 || currentLeave >= previousLeave * 1.5)
    ) {
      candidates.push({
        type: WorkforceInsightType.HIGH_LEAVE_ACTIVITY,
        severity:
          currentLeave >= 10 && (previousLeave === 0 || currentLeave >= previousLeave * 2)
            ? WorkforceInsightSeverity.HIGH
            : WorkforceInsightSeverity.MEDIUM,
        explanation: `${currentLeave} approved leave days start in the latest 30 days versus ${previousLeave} in the preceding 30 days. The rule opens at 5 days when activity rises by at least 2 days and 50% over a non-zero baseline.`,
        evidence: {
          rule: 'Latest 30-day approved leave is at least 5 days, at least 2 days above the prior period, and at least 50% higher when the prior period is non-zero.',
          window: range,
          metrics: { previous30DayApprovedDays: previousLeave, latest30DayApprovedDays: currentLeave },
          references: leave.map((request) => ({ type: 'LeaveRequest', id: request.id })),
        },
      });
    }

    const qualifiedPulses = pulses
      .filter((pulse) => pulse.responses.length >= pulse.minimumResponses)
      .map((pulse) => ({ ...pulse, average: this.average(pulse.responses.map((response) => response.score)) }));
    const previousPulse = qualifiedPulses.at(-2);
    const currentPulse = qualifiedPulses.at(-1);
    if (previousPulse && currentPulse) {
      const decline = Number((previousPulse.average - currentPulse.average).toFixed(2));
      if (decline >= 0.5) {
        candidates.push({
          type: WorkforceInsightType.DECLINING_ENGAGEMENT,
          severity: decline >= 1 ? WorkforceInsightSeverity.HIGH : WorkforceInsightSeverity.MEDIUM,
          explanation: `Protected engagement average declined from ${previousPulse.average}/5 in “${previousPulse.title}” to ${currentPulse.average}/5 in “${currentPulse.title}”, a decrease of ${decline}. Both pulses met their configured anonymity thresholds.`,
          evidence: {
            rule: 'The latest two anonymity-qualified pulse averages differ by at least 0.5 points downward on the 1–5 scale.',
            window: { from: this.dateKey(previousPulse.closesAt), to: this.dateKey(currentPulse.closesAt) },
            metrics: {
              previousAverage: previousPulse.average,
              latestAverage: currentPulse.average,
              decline,
              previousResponses: previousPulse.responses.length,
              latestResponses: currentPulse.responses.length,
            },
            references: [
              { type: 'EngagementPulse', id: previousPulse.id },
              { type: 'EngagementPulse', id: currentPulse.id },
            ],
          },
        });
      }
    }

    const completedReviews = reviews.filter((review) => review.status === 'COMPLETE').length;
    const completionRate = reviews.length ? Number(((completedReviews / reviews.length) * 100).toFixed(1)) : 100;
    if (reviews.length >= 3 && completionRate < 70) {
      candidates.push({
        type: WorkforceInsightType.LOW_REVIEW_COMPLETION,
        severity: completionRate < 40 ? WorkforceInsightSeverity.HIGH : WorkforceInsightSeverity.MEDIUM,
        explanation: `${completedReviews} of ${reviews.length} reviews due in the last 90 days are complete (${completionRate}%). The rule opens when at least 3 reviews are due and completion is below 70%.`,
        evidence: {
          rule: 'At least 3 reviews were due in the last 90 days and fewer than 70% are complete.',
          window: { from: this.dateKey(reviewWindowStart), to: this.dateKey(organizationToday) },
          metrics: {
            reviewsDue: reviews.length,
            reviewsCompleted: completedReviews,
            completionPercent: completionRate,
          },
          references: reviews.map((review) => ({ type: 'PerformanceReview', id: review.id })),
        },
      });
    }

    const uncoveredOpenings = openings.filter((opening) => opening.applications.length === 0);
    if (uncoveredOpenings.length) {
      candidates.push({
        type: WorkforceInsightType.HIRING_GAP,
        severity: uncoveredOpenings.length >= 3 ? WorkforceInsightSeverity.HIGH : WorkforceInsightSeverity.MEDIUM,
        explanation: `${uncoveredOpenings.length} open role${uncoveredOpenings.length === 1 ? '' : 's'} currently ${uncoveredOpenings.length === 1 ? 'has' : 'have'} no active candidates. This is a pipeline coverage indicator, not a hiring recommendation.`,
        evidence: {
          rule: 'An open job has no applications outside the HIRED or REJECTED stages.',
          window: { from: this.dateKey(organizationToday), to: this.dateKey(organizationToday) },
          metrics: { openRoles: openings.length, openRolesWithoutActiveCandidates: uncoveredOpenings.length },
          references: uncoveredOpenings.map((opening) => ({ type: 'JobOpening', id: opening.id })),
        },
      });
    }

    const scopeKey = departmentId ?? 'organization';
    const activeFingerprints = candidates.map((candidate) => `${access.organizationId}:${scopeKey}:${candidate.type}`);
    await this.prisma.$transaction(async (transaction) => {
      for (const candidate of candidates) {
        const fingerprint = `${access.organizationId}:${scopeKey}:${candidate.type}`;
        const previousEpisode = await transaction.workforceInsight.findUnique({
          where: { fingerprint },
          select: { id: true, status: true },
        });
        if (previousEpisode?.status === 'RESOLVED') {
          await transaction.workforceInsight.update({
            where: { id: previousEpisode.id },
            data: { fingerprint: `${fingerprint}:resolved:${previousEpisode.id}` },
          });
        }
        await transaction.workforceInsight.upsert({
          where: { fingerprint },
          create: {
            organizationId: access.organizationId,
            departmentId,
            teamId: null,
            fingerprint,
            type: candidate.type,
            severity: candidate.severity,
            status: 'OPEN',
            explanation: candidate.explanation,
            evidence: candidate.evidence,
            detectedAt: now,
          },
          update: {
            severity: candidate.severity,
            status: 'OPEN',
            explanation: candidate.explanation,
            evidence: candidate.evidence,
            resolvedAt: null,
          },
        });
      }
      const staleInsights = await transaction.workforceInsight.findMany({
        where: {
          organizationId: access.organizationId,
          departmentId,
          teamId: null,
          status: 'OPEN',
          ...(activeFingerprints.length ? { fingerprint: { notIn: activeFingerprints } } : {}),
        },
        select: { id: true, fingerprint: true },
      });
      for (const staleInsight of staleInsights) {
        await transaction.workforceInsight.update({
          where: { id: staleInsight.id },
          data: {
            status: 'RESOLVED',
            resolvedAt: now,
            fingerprint: `${staleInsight.fingerprint}:resolved:${staleInsight.id}`,
          },
        });
      }
    });

    const rows = await this.prisma.workforceInsight.findMany({
      where: {
        organizationId: access.organizationId,
        // Each scope is evaluated separately: an organization view lists organization-level insights only, because
        // department rows are only refreshed when that department is evaluated and would show as stale duplicates.
        departmentId,
      },
      orderBy: [{ status: 'asc' }, { detectedAt: 'desc' }],
    });
    const severityOrder: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    return {
      generatedAt: now.toISOString(),
      scope: access.kind,
      methodology:
        'Deterministic rules evaluate governed workforce records. Insights explain observed conditions and never make employment decisions.',
      insights: rows.sort(
        (left, right) =>
          Number(left.status !== 'OPEN') - Number(right.status !== 'OPEN') ||
          severityOrder[left.severity] - severityOrder[right.severity] ||
          right.detectedAt.getTime() - left.detectedAt.getTime(),
      ),
    };
  }
}
