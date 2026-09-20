import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}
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
    const today = new Date();
    const workDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const year = today.getUTCFullYear();
    const [people, departments, pending, myPending, unread, balances, attendance, lifecycle, openRoles, onboardingPlans, offboardingPlans, openReviews, goals, enrollments, latestPay] = await Promise.all([
      this.prisma.employee.count({ where: { ...employeeScope, status: 'ACTIVE' } }),
      this.prisma.department.count({ where: { organizationId: auth.organizationId, ...(scopedDepartmentId ? { id: scopedDepartmentId } : {}) } }),
      this.prisma.leaveRequest.count({ where: { ...requestScope, status: 'PENDING' } }),
      this.prisma.leaveRequest.count({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, status: 'PENDING' } }),
      this.prisma.notification.count({ where: { organizationId: auth.organizationId, userId: auth.userId, status: 'UNREAD' } }),
      this.prisma.leaveBalance.findMany({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, year } }),
      this.prisma.attendanceEntry.findUnique({ where: { organizationId_employeeId_workDate: { organizationId: auth.organizationId, employeeId: auth.employeeId, workDate } } }),
      this.prisma.lifecycleTask.count({ where: { organizationId: auth.organizationId, status: { not: 'COMPLETE' }, ...(organizationWide ? {} : scopedDepartmentId ? { plan: { employee: { departmentId: scopedDepartmentId } } } : { assigneeUserId: auth.userId }) } }),
      this.prisma.jobOpening.count({ where: { organizationId: auth.organizationId, status: 'OPEN', ...(scopedDepartmentId ? { departmentId: scopedDepartmentId } : {}) } }),
      this.prisma.lifecyclePlan.count({ where: { organizationId: auth.organizationId, type: 'ONBOARDING', status: { in: ['NOT_STARTED', 'IN_PROGRESS'] }, ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}) } }),
      this.prisma.lifecyclePlan.count({ where: { organizationId: auth.organizationId, type: 'OFFBOARDING', status: { in: ['NOT_STARTED', 'IN_PROGRESS'] }, ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}) } }),
      this.prisma.performanceReview.count({ where: { organizationId: auth.organizationId, status: { not: 'COMPLETE' }, ...(scopedDepartmentId ? { employee: { departmentId: scopedDepartmentId } } : {}) } }),
      this.prisma.performanceGoal.aggregate({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, status: 'ACTIVE' }, _avg: { progress: true }, _count: { _all: true } }),
      this.prisma.courseEnrollment.findMany({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId }, select: { progress: true, course: { select: { durationMinutes: true } } } }),
      this.prisma.payrollItem.findFirst({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, run: { status: { in: ['APPROVED', 'PAID'] } } }, select: { run: { select: { payDate: true } } }, orderBy: { run: { payDate: 'desc' } } }),
    ]);
    const available = balances.reduce((sum, balance) => sum + Number(balance.entitled) - Number(balance.used) - Number(balance.pending), 0);
    const workedUntil = attendance?.checkOutAt ?? new Date();
    const workedMinutes = attendance ? Math.max(0, Math.floor((workedUntil.getTime() - attendance.checkInAt.getTime()) / 60_000)) : 0;
    const learningMinutes = enrollments.reduce((sum, enrollment) => sum + Math.round(enrollment.course.durationMinutes * enrollment.progress / 100), 0);
    const learningProgress = enrollments.length ? Math.round(enrollments.reduce((sum, enrollment) => sum + enrollment.progress, 0) / enrollments.length) : 0;
    return {
      greeting: `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${auth.displayName.split(' ')[0]}`,
      role,
      metrics: role === 'EMPLOYEE'
        ? [
            { label: 'Available leave', value: `${available} days`, detail: 'Current annual balance', tone: 'green' },
            { label: 'My requests', value: String(pending), detail: 'Pending decisions', tone: 'orange' },
            { label: 'Today', value: attendance?.checkOutAt ? 'Complete' : attendance ? 'Checked in' : 'Not started', detail: `${unread} unread · ${lifecycle} lifecycle tasks`, tone: 'blue' },
          ]
        : [
            { label: 'Active workforce', value: String(people), detail: 'Current employees', tone: 'blue' },
            { label: 'Leave approvals', value: String(pending), detail: 'Awaiting decision', tone: 'orange' },
            { label: 'Lifecycle tasks', value: String(lifecycle), detail: `${unread} unread notifications`, tone: 'green' },
          ],
      actions: role === 'EMPLOYEE'
        ? [
            { id: 'request-leave', title: 'Request leave', detail: 'Submit time away for approval', href: '/workspace/leave' },
            { id: 'profile', title: 'Review my profile', detail: 'Confirm your employment information', href: '/workspace/people' },
            { id: 'attendance', title: attendance ? 'Review attendance' : 'Check in', detail: attendance ? 'View recent working records' : 'Start today’s workday', href: '/workspace/attendance' },
          ]
        : [
            { id: 'approvals', title: 'Review leave requests', detail: `${pending} request${pending === 1 ? '' : 's'} waiting`, href: '/workspace/leave' },
            { id: 'people', title: 'Open people directory', detail: `${people} active employees`, href: '/workspace/people' },
            { id: 'lifecycle', title: 'Open lifecycle workflows', detail: `${lifecycle} tasks remain`, href: '/workspace/lifecycle' },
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
      responsibility: { people, departments, pendingApprovals: pending, lifecycleTasks: lifecycle, openRoles, onboardingPlans, offboardingPlans, openReviews },
    };
  }
}
