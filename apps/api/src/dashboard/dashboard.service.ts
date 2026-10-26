import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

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
      return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
    } catch {
      throw new BadRequestException('The organization timezone is not configured correctly');
    }
  }

  async workItems(auth: AuthContext) {
    const isHr = auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
    const executive = auth.roles.find((entry) => entry.role === 'EXECUTIVE');
    const role = isHr ? 'HR' : executive ? 'EXECUTIVE' : 'EMPLOYEE';
    const departmentId = executive?.scope === 'DEPARTMENT' ? executive.departmentId : undefined;
    const employeeFilter = departmentId ? { departmentId } : {};
    const now = new Date();

    const [leave, lifecycle, requests, reviews, applications] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where:
          role === 'EMPLOYEE'
            ? { organizationId: auth.organizationId, employeeId: auth.employeeId, status: 'PENDING' }
            : {
                organizationId: auth.organizationId,
                status: 'PENDING',
                ...(departmentId ? { employee: employeeFilter } : {}),
              },
        include: { employee: { select: { firstName: true, lastName: true } }, policy: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      }),
      this.prisma.lifecycleTask.findMany({
        where: {
          organizationId: auth.organizationId,
          status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] },
          ...(role === 'EMPLOYEE'
            ? { assigneeUserId: auth.userId }
            : departmentId
              ? { plan: { employee: employeeFilter } }
              : {}),
        },
        include: { plan: { include: { employee: { select: { firstName: true, lastName: true } } } } },
        orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
        take: 20,
      }),
      role === 'EXECUTIVE'
        ? Promise.resolve([])
        : this.prisma.serviceRequest.findMany({
            where: {
              organizationId: auth.organizationId,
              status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_ON_EMPLOYEE'] },
              ...(role === 'EMPLOYEE' ? { requesterUserId: auth.userId } : {}),
            },
            include: {
              requester: { include: { employee: { select: { firstName: true, lastName: true, departmentId: true } } } },
            },
            orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
            take: 20,
          }),
      this.prisma.performanceReview.findMany({
        where: {
          organizationId: auth.organizationId,
          status: { not: 'COMPLETE' },
          ...(role === 'EMPLOYEE' ? { employeeId: auth.employeeId } : departmentId ? { employee: employeeFilter } : {}),
        },
        include: { employee: { select: { firstName: true, lastName: true } } },
        orderBy: { dueDate: 'asc' },
        take: 20,
      }),
      role === 'HR'
        ? this.prisma.jobApplication.findMany({
            where: {
              organizationId: auth.organizationId,
              stage: { in: ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER'] },
            },
            include: {
              candidate: { select: { firstName: true, lastName: true } },
              jobOpening: { select: { title: true } },
            },
            orderBy: { updatedAt: 'asc' },
            take: 20,
          })
        : Promise.resolve([]),
    ]);

    const priorityForDate = (date: Date | null | undefined) =>
      date && date.getTime() < now.getTime()
        ? 'URGENT'
        : date && date.getTime() < now.getTime() + 3 * 86_400_000
          ? 'HIGH'
          : 'NORMAL';
    const items = [
      ...leave.map((item) => ({
        id: `leave:${item.id}`,
        type: 'LEAVE',
        title:
          role === 'EMPLOYEE'
            ? `${item.policy.name} request`
            : `Review leave for ${item.employee.firstName} ${item.employee.lastName}`,
        detail: `${Number(item.days)} day${Number(item.days) === 1 ? '' : 's'} · ${item.reason}`,
        status: item.status,
        priority: 'NORMAL',
        dueAt: item.startDate.toISOString(),
        createdAt: item.createdAt.toISOString(),
        route: role === 'EMPLOYEE' ? 'My Leave' : 'Attendance & Leave',
        action: role === 'EMPLOYEE' ? 'Track request' : 'Review request',
      })),
      ...lifecycle.map((item) => ({
        id: `lifecycle:${item.id}`,
        type: item.plan.type,
        title: item.title,
        detail: `${item.plan.employee.firstName} ${item.plan.employee.lastName} · ${item.plan.type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding'}`,
        status: item.status,
        priority: priorityForDate(item.dueAt),
        dueAt: item.dueAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
        route: item.plan.type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding',
        action: 'Open task',
      })),
      ...requests.map((item) => ({
        id: `request:${item.id}`,
        type: 'REQUEST',
        title: item.subject,
        detail: `${item.category} · ${item.requester.employee ? `${item.requester.employee.firstName} ${item.requester.employee.lastName}` : item.requester.email}`,
        status: item.status,
        priority: item.priority,
        dueAt: null,
        createdAt: item.createdAt.toISOString(),
        route: role === 'EMPLOYEE' ? 'My Requests' : 'HR Operations',
        action: item.status === 'WAITING_ON_EMPLOYEE' ? 'Respond' : 'Open request',
      })),
      ...reviews.map((item) => ({
        id: `review:${item.id}`,
        type: 'PERFORMANCE',
        title: `${item.cycleName} review`,
        detail: `${item.employee.firstName} ${item.employee.lastName} · ${item.status.replaceAll('_', ' ')}`,
        status: item.status,
        priority: priorityForDate(item.dueDate),
        dueAt: item.dueDate.toISOString(),
        createdAt: item.createdAt.toISOString(),
        route: role === 'EMPLOYEE' ? 'My Performance' : 'Performance',
        action: 'Open review',
      })),
      ...applications.map((item) => ({
        id: `application:${item.id}`,
        type: 'RECRUITMENT',
        title: `${item.candidate.firstName} ${item.candidate.lastName}`,
        detail: `${item.jobOpening.title} · ${item.stage}`,
        status: item.stage,
        priority: item.stage === 'OFFER' ? 'HIGH' : 'NORMAL',
        dueAt: null,
        createdAt: item.appliedAt.toISOString(),
        route: 'Recruitment',
        action: 'Open application',
      })),
    ];
    const rank: Record<string, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
    return {
      role,
      generatedAt: now.toISOString(),
      items: items.sort(
        (a, b) =>
          (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2) ||
          new Date(a.dueAt ?? a.createdAt).getTime() - new Date(b.dueAt ?? b.createdAt).getTime(),
      ),
    };
  }

  async summary(auth: AuthContext) {
    const isHr = auth.roles.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION');
    const executive = auth.roles.find((entry) => entry.role === 'EXECUTIVE');
    const role = isHr ? 'HR' : executive ? 'EXECUTIVE' : 'EMPLOYEE';
    const organizationWide = isHr || executive?.scope === 'ORGANIZATION';
    const scopedDepartmentId = executive?.scope === 'DEPARTMENT' ? executive.departmentId : undefined;
    const employeeScope = organizationWide
      ? { organizationId: auth.organizationId }
      : scopedDepartmentId
        ? { organizationId: auth.organizationId, departmentId: scopedDepartmentId }
        : { organizationId: auth.organizationId, id: auth.employeeId };
    const requestScope = organizationWide
      ? { organizationId: auth.organizationId }
      : scopedDepartmentId
        ? { organizationId: auth.organizationId, employee: { departmentId: scopedDepartmentId } }
        : { organizationId: auth.organizationId, employeeId: auth.employeeId };
    const workDate = await this.organizationWorkDate(auth.organizationId);
    const year = workDate.getUTCFullYear();
    const [
      people,
      departments,
      pending,
      myPending,
      unread,
      balances,
      attendance,
      lifecycle,
      openRoles,
      onboardingPlans,
      offboardingPlans,
      openReviews,
      goals,
      enrollments,
      latestPay,
      attendanceRecordedToday,
      onLeaveToday,
      hiringApplications,
    ] = await Promise.all([
      this.prisma.employee.count({ where: { ...employeeScope, status: 'ACTIVE' } }),
      this.prisma.department.count({
        where: { organizationId: auth.organizationId, ...(scopedDepartmentId ? { id: scopedDepartmentId } : {}) },
      }),
      this.prisma.leaveRequest.count({ where: { ...requestScope, status: 'PENDING' } }),
      this.prisma.leaveRequest.count({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId, status: 'PENDING' },
      }),
      this.prisma.notification.count({
        where: { organizationId: auth.organizationId, userId: auth.userId, status: 'UNREAD' },
      }),
      this.prisma.leaveBalance.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId, year },
      }),
      this.prisma.attendanceEntry.findUnique({
        where: {
          organizationId_employeeId_workDate: {
            organizationId: auth.organizationId,
            employeeId: auth.employeeId,
            workDate,
          },
        },
      }),
      this.prisma.lifecycleTask.count({
        where: {
          organizationId: auth.organizationId,
          status: { not: 'COMPLETE' },
          ...(organizationWide
            ? {}
            : scopedDepartmentId
              ? { plan: { employee: { departmentId: scopedDepartmentId } } }
              : { assigneeUserId: auth.userId }),
        },
      }),
      this.prisma.jobOpening.count({
        where: {
          organizationId: auth.organizationId,
          status: 'OPEN',
          ...(scopedDepartmentId ? { departmentId: scopedDepartmentId } : {}),
        },
      }),
      this.prisma.lifecyclePlan.count({
        where: {
          organizationId: auth.organizationId,
          type: 'ONBOARDING',
          status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
          ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}),
        },
      }),
      this.prisma.lifecyclePlan.count({
        where: {
          organizationId: auth.organizationId,
          type: 'OFFBOARDING',
          status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
          ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}),
        },
      }),
      this.prisma.performanceReview.count({
        where: {
          organizationId: auth.organizationId,
          status: { not: 'COMPLETE' },
          ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}),
        },
      }),
      this.prisma.performanceGoal.aggregate({
        where: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'AT_RISK'] },
        },
        _avg: { progress: true },
        _count: { _all: true },
      }),
      this.prisma.courseEnrollment.findMany({
        where: { organizationId: auth.organizationId, employeeId: auth.employeeId },
        select: { progress: true, course: { select: { durationMinutes: true } } },
      }),
      this.prisma.payrollItem.findFirst({
        where: {
          organizationId: auth.organizationId,
          employeeId: auth.employeeId,
          run: { status: { in: ['APPROVED', 'PAID'] } },
        },
        select: { run: { select: { payDate: true } } },
        orderBy: { run: { payDate: 'desc' } },
      }),
      this.prisma.attendanceEntry.count({
        where: {
          organizationId: auth.organizationId,
          workDate,
          ...(organizationWide
            ? {}
            : scopedDepartmentId
              ? { employee: { departmentId: scopedDepartmentId } }
              : { employeeId: auth.employeeId }),
        },
      }),
      this.prisma.leaveRequest.count({
        where: {
          organizationId: auth.organizationId,
          status: 'APPROVED',
          startDate: { lte: workDate },
          endDate: { gte: workDate },
          ...(organizationWide
            ? {}
            : scopedDepartmentId
              ? { employee: { departmentId: scopedDepartmentId } }
              : { employeeId: auth.employeeId }),
        },
      }),
      this.prisma.jobApplication.findMany({
        where: {
          organizationId: auth.organizationId,
          stage: { in: ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER'] },
          ...(scopedDepartmentId ? { jobOpening: { departmentId: scopedDepartmentId } } : {}),
        },
        select: { stage: true },
      }),
    ]);
    const available = balances.reduce(
      (sum, balance) => sum + Number(balance.entitled) - Number(balance.used) - Number(balance.pending),
      0,
    );
    const workedUntil = attendance?.checkOutAt ?? new Date();
    const workedMinutes = attendance
      ? Math.max(0, Math.floor((workedUntil.getTime() - attendance.checkInAt.getTime()) / 60_000))
      : 0;
    const learningMinutes = enrollments.reduce(
      (sum, enrollment) => sum + Math.round((enrollment.course.durationMinutes * enrollment.progress) / 100),
      0,
    );
    const learningProgress = enrollments.length
      ? Math.round(enrollments.reduce((sum, enrollment) => sum + enrollment.progress, 0) / enrollments.length)
      : 0;
    return {
      greeting: `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${auth.displayName.split(' ')[0]}`,
      role,
      metrics:
        role === 'EMPLOYEE'
          ? [
              { label: 'Available leave', value: `${available} days`, detail: 'Current annual balance', tone: 'green' },
              { label: 'My requests', value: String(pending), detail: 'Pending decisions', tone: 'orange' },
              {
                label: 'Today',
                value: attendance?.checkOutAt ? 'Complete' : attendance ? 'Checked in' : 'Not started',
                detail: `${unread} unread · ${lifecycle} lifecycle tasks`,
                tone: 'blue',
              },
            ]
          : [
              { label: 'Active workforce', value: String(people), detail: 'Current employees', tone: 'blue' },
              { label: 'Leave approvals', value: String(pending), detail: 'Awaiting decision', tone: 'orange' },
              {
                label: 'Lifecycle tasks',
                value: String(lifecycle),
                detail: `${unread} unread notifications`,
                tone: 'green',
              },
            ],
      actions:
        role === 'EMPLOYEE'
          ? [
              {
                id: 'request-leave',
                title: 'Request leave',
                detail: 'Submit time away for approval',
                href: '/workspace/leave',
              },
              {
                id: 'profile',
                title: 'Review my profile',
                detail: 'Confirm your employment information',
                href: '/workspace/people',
              },
              {
                id: 'attendance',
                title: attendance ? 'Review attendance' : 'Check in',
                detail: attendance ? 'View recent working records' : 'Start today’s workday',
                href: '/workspace/attendance',
              },
            ]
          : [
              {
                id: 'approvals',
                title: 'Review leave requests',
                detail: `${pending} request${pending === 1 ? '' : 's'} waiting`,
                href: '/workspace/leave',
              },
              {
                id: 'people',
                title: 'Open people directory',
                detail: `${people} active employees`,
                href: '/workspace/people',
              },
              {
                id: 'lifecycle',
                title: 'Open lifecycle workflows',
                detail: `${lifecycle} tasks remain`,
                href: '/workspace/lifecycle',
              },
            ],
      personal: {
        attendanceStatus: attendance?.checkOutAt ? 'COMPLETE' : attendance ? 'CHECKED_IN' : 'NOT_STARTED',
        checkedInAt: attendance?.checkInAt.toISOString() ?? null,
        workedMinutes,
        availableLeaveDays: available,
        pendingLeaveRequests: myPending,
        goalProgress: Math.round(goals._avg.progress ?? 0),
        activeGoals: goals._count._all,
        learningMinutes,
        learningProgress,
        latestPayDate: latestPay?.run.payDate.toISOString() ?? null,
      },
      responsibility: {
        people,
        departments,
        pendingApprovals: pending,
        lifecycleTasks: lifecycle,
        openRoles,
        onboardingPlans,
        offboardingPlans,
        openReviews,
        attendanceRecordedToday,
        onLeaveToday,
        applications: hiringApplications.length,
        screening: hiringApplications.filter((application) => application.stage === 'SCREENING').length,
        interviews: hiringApplications.filter((application) => application.stage === 'INTERVIEW').length,
        offers: hiringApplications.filter((application) => application.stage === 'OFFER').length,
      },
    };
  }
}
