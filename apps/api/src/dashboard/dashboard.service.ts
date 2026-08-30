import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}
  async summary(auth: AuthContext) {
    const role = auth.roles.some((entry) => entry.role === 'HR') ? 'HR' : auth.roles.some((entry) => entry.role === 'EXECUTIVE') ? 'EXECUTIVE' : 'EMPLOYEE';
    const today = new Date();
    const workDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const [people, pending, unread, balance, attendance, lifecycle] = await Promise.all([
      this.prisma.employee.count({ where: { organizationId: auth.organizationId, status: 'ACTIVE' } }),
      this.prisma.leaveRequest.count({ where: { organizationId: auth.organizationId, status: 'PENDING', ...(role === 'EMPLOYEE' ? { employeeId: auth.employeeId } : {}) } }),
      this.prisma.notification.count({ where: { organizationId: auth.organizationId, userId: auth.userId, status: 'UNREAD' } }),
      this.prisma.leaveBalance.findFirst({ where: { organizationId: auth.organizationId, employeeId: auth.employeeId, year: new Date().getUTCFullYear() } }),
      this.prisma.attendanceEntry.findUnique({ where: { organizationId_employeeId_workDate: { organizationId: auth.organizationId, employeeId: auth.employeeId, workDate } } }),
      this.prisma.lifecycleTask.count({ where: { organizationId: auth.organizationId, status: { not: 'COMPLETE' }, ...(role === 'EMPLOYEE' ? { assigneeUserId: auth.userId } : {}) } }),
    ]);
    const available = balance ? Number(balance.entitled) - Number(balance.used) - Number(balance.pending) : 0;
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
    };
  }
}
