import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  private departmentScope(auth: AuthContext) {
    const assignment = auth.roles.find((entry) => entry.role === 'EXECUTIVE' && entry.scope === 'DEPARTMENT');
    return assignment?.departmentId ?? undefined;
  }

  async summary(auth: AuthContext) {
    const departmentId = this.departmentScope(auth);
    const employeeWhere = { organizationId: auth.organizationId, ...(departmentId ? { departmentId } : {}) };
    const employeeIds = (await this.prisma.employee.findMany({ where: employeeWhere, select: { id: true } })).map((entry) => entry.id);
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [employees, departments, openings, applications, leavePending, goals, reviews, attendance, payroll, audit] = await Promise.all([
      this.prisma.employee.groupBy({ by: ['status', 'departmentId'], where: employeeWhere, _count: { _all: true } }),
      this.prisma.department.findMany({ where: { organizationId: auth.organizationId, ...(departmentId ? { id: departmentId } : {}) }, select: { id: true, name: true } }),
      this.prisma.jobOpening.count({ where: { organizationId: auth.organizationId, status: 'OPEN', ...(departmentId ? { departmentId } : {}) } }),
      this.prisma.jobApplication.count({ where: { organizationId: auth.organizationId, stage: { notIn: ['HIRED', 'REJECTED'] }, ...(departmentId ? { jobOpening: { departmentId } } : {}) } }),
      this.prisma.leaveRequest.count({ where: { organizationId: auth.organizationId, status: 'PENDING', employeeId: { in: employeeIds } } }),
      this.prisma.performanceGoal.aggregate({ where: { organizationId: auth.organizationId, employeeId: { in: employeeIds }, status: 'ACTIVE' }, _avg: { progress: true }, _count: { _all: true } }),
      this.prisma.performanceReview.count({ where: { organizationId: auth.organizationId, employeeId: { in: employeeIds }, status: { not: 'COMPLETE' } } }),
      this.prisma.attendanceEntry.count({ where: { organizationId: auth.organizationId, employeeId: { in: employeeIds }, workDate: { gte: since } } }),
      this.prisma.payrollItem.aggregate({ where: { organizationId: auth.organizationId, employeeId: { in: employeeIds }, run: { status: { in: ['APPROVED', 'PAID'] } } }, _sum: { netPay: true }, _count: { _all: true } }),
      this.prisma.auditLog.findMany({ where: { organizationId: auth.organizationId }, select: { id: true, action: true, resourceType: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 12 }),
    ]);
    const names = new Map(departments.map((entry) => [entry.id, entry.name]));
    const headcount = employees.reduce((sum, entry) => sum + entry._count._all, 0);
    const active = employees.filter((entry) => entry.status === 'ACTIVE').reduce((sum, entry) => sum + entry._count._all, 0);
    const departmentBreakdown = departments.map((department) => ({ name: department.name, count: employees.filter((entry) => entry.departmentId === department.id).reduce((sum, entry) => sum + entry._count._all, 0) })).sort((a, b) => b.count - a.count);
    return {
      generatedAt: new Date().toISOString(),
      scope: departmentId ? names.get(departmentId) ?? 'Assigned department' : 'Whole organization',
      metrics: { headcount, active, openRoles: openings, activeCandidates: applications, pendingLeave: leavePending, activeGoals: goals._count._all, averageGoalProgress: Math.round(goals._avg.progress ?? 0), overdueReviews: reviews, attendanceRecords30d: attendance, payrollNet: Number(payroll._sum.netPay ?? 0), payrollRecords: payroll._count._all },
      departments: departmentBreakdown,
      audit,
    };
  }

  async csv(auth: AuthContext) {
    const data = await this.summary(auth);
    const rows = [['Metric', 'Value'], ...Object.entries(data.metrics).map(([key, value]) => [key, String(value)]), [], ['Department', 'Headcount'], ...data.departments.map((entry) => [entry.name, String(entry.count)])];
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
    return rows.map((row) => row.map(escape).join(',')).join('\r\n');
  }
}
