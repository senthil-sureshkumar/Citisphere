import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { assertIndependentDecision } from '../auth/independent-decision';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCourseDto,
  CreateGoalDto,
  CreateMyGoalDto,
  CreateReviewDto,
  EnrollDto,
  UpdateCourseDto,
  UpdateEnrollmentDto,
  UpdateGoalDto,
  UpdateReviewDto,
} from './talent.dto';

@Injectable()
export class TalentService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((item) => item.role === 'HR' && item.scope === 'ORGANIZATION');
  }
  /** Individual goals and reviews are HR or self. Executives use the scoped aggregates in Workforce Intelligence. */
  private scopedEmployee(auth: AuthContext) {
    return this.isHr(auth)
      ? { organizationId: auth.organizationId }
      : { organizationId: auth.organizationId, id: auth.employeeId };
  }
  private goalStatus(progress: number, targetDate: Date, currentStatus?: string) {
    if (currentStatus === 'CANCELED') return 'CANCELED' as const;
    if (progress >= 100) return 'COMPLETED' as const;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (targetDate < today) return 'AT_RISK' as const;
    return progress <= 0 ? ('NOT_STARTED' as const) : ('IN_PROGRESS' as const);
  }
  private goalTargetDate(value: string) {
    const targetDate = new Date(value);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (targetDate < today) throw new BadRequestException('Goal due date cannot be in the past');
    return targetDate;
  }
  async goals(auth: AuthContext, selfOnly = false) {
    const goals = await this.prisma.performanceGoal.findMany({
      where: {
        organizationId: auth.organizationId,
        employee: selfOnly ? { organizationId: auth.organizationId, id: auth.employeeId } : this.scopedEmployee(auth),
      },
      include: { employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true } } },
      orderBy: { targetDate: 'asc' },
    });
    return goals.map((goal) => ({
      ...goal,
      status: this.goalStatus(goal.progress, goal.targetDate, goal.status),
    }));
  }
  async createGoal(auth: AuthContext, input: CreateGoalDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    const employeeId = input.employeeId;
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId: auth.organizationId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const goal = await this.prisma.performanceGoal.create({
      data: {
        organizationId: auth.organizationId,
        employeeId,
        title: input.title.trim(),
        description: input.description.trim(),
        successCriteria: input.successCriteria?.trim() || null,
        source: 'ASSIGNED',
        status: 'NOT_STARTED',
        progress: 0,
        targetDate: this.goalTargetDate(input.targetDate),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'PERFORMANCE_GOAL_CREATED',
        resourceType: 'PerformanceGoal',
        resourceId: goal.id,
      },
    });
    return goal;
  }
  async createMyGoal(auth: AuthContext, input: CreateMyGoalDto) {
    const targetDate = this.goalTargetDate(input.targetDate);
    const employee = await this.prisma.employee.findFirst({
      where: { id: auth.employeeId, organizationId: auth.organizationId },
      select: { id: true },
    });
    if (!employee) throw new NotFoundException('Employee profile not found');
    const goal = await this.prisma.performanceGoal.create({
      data: {
        organizationId: auth.organizationId,
        employeeId: auth.employeeId,
        title: input.title.trim(),
        description: input.description.trim(),
        successCriteria: input.successCriteria.trim(),
        source: 'PERSONAL',
        status: 'NOT_STARTED',
        progress: 0,
        targetDate,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'PERSONAL_GOAL_CREATED',
        resourceType: 'PerformanceGoal',
        resourceId: goal.id,
      },
    });
    return goal;
  }
  async updateGoal(auth: AuthContext, id: string, input: UpdateGoalDto) {
    const goal = await this.prisma.performanceGoal.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!goal) throw new NotFoundException('Goal not found');
    if (goal.employeeId !== auth.employeeId && !this.isHr(auth))
      throw new ForbiddenException('Goal is outside your scope');
    if (goal.status === 'CANCELED') throw new ConflictException('A canceled goal cannot be updated');
    const status = this.goalStatus(input.progress, goal.targetDate);
    const updated = await this.prisma.performanceGoal.update({
      where: { id },
      data: { progress: input.progress, status },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'PERFORMANCE_GOAL_UPDATED',
        resourceType: 'PerformanceGoal',
        resourceId: id,
        metadata: { progress: input.progress, status },
      },
    });
    return updated;
  }
  reviews(auth: AuthContext, selfOnly = false) {
    return this.prisma.performanceReview.findMany({
      where: {
        organizationId: auth.organizationId,
        employee: selfOnly ? { organizationId: auth.organizationId, id: auth.employeeId } : this.scopedEmployee(auth),
      },
      include: { employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true, managerId: true } } },
      orderBy: { dueDate: 'asc' },
    });
  }
  async createReview(auth: AuthContext, input: CreateReviewDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    if (
      !(await this.prisma.employee.findFirst({ where: { id: input.employeeId, organizationId: auth.organizationId } }))
    )
      throw new NotFoundException('Employee not found');
    try {
      return await this.prisma.performanceReview.create({
        data: {
          organizationId: auth.organizationId,
          employeeId: input.employeeId,
          cycleName: input.cycleName.trim(),
          dueDate: new Date(input.dueDate),
          status: 'SELF_REVIEW',
        },
      });
    } catch {
      throw new ConflictException('A review for this employee and cycle already exists');
    }
  }
  async updateReview(auth: AuthContext, id: string, input: UpdateReviewDto) {
    const review = await this.prisma.performanceReview.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: { employee: true },
    });
    if (!review) throw new NotFoundException('Review not found');
    const isSelf = review.employeeId === auth.employeeId;
    const isManager = review.employee.managerId === auth.employeeId;
    const hr = this.isHr(auth);
    if (!isSelf && !isManager && !hr) throw new ForbiddenException('Review is outside your scope');
    const next: Record<string, string[]> = {
      NOT_STARTED: ['SELF_REVIEW'],
      SELF_REVIEW: ['MANAGER_REVIEW'],
      MANAGER_REVIEW: ['COMPLETE'],
      COMPLETE: [],
    };
    if (!next[review.status]?.includes(input.status))
      throw new ConflictException(`A review cannot move from ${review.status} to ${input.status}`);
    if (isSelf && input.status !== 'MANAGER_REVIEW' && !hr)
      throw new ForbiddenException('Employees can only submit their self-review to their manager');
    if (isSelf && !hr && input.rating !== undefined)
      throw new ForbiddenException('Employees cannot record a manager rating');
    if (input.status === 'COMPLETE' && !isManager && !hr)
      throw new ForbiddenException('Only the employee manager or HR can complete this review');
    if (input.status === 'COMPLETE' && !input.rating)
      throw new ConflictException('A rating is required to complete a performance review');
    if (input.status === 'COMPLETE')
      await assertIndependentDecision(this.prisma, auth, review.employeeId, 'Completing a performance review');
    const updated = await this.prisma.performanceReview.update({
      where: { id },
      data: {
        status: input.status,
        selfSummary:
          isSelf && input.status === 'MANAGER_REVIEW' && input.summary ? input.summary.trim() : review.selfSummary,
        managerSummary: input.status === 'COMPLETE' && input.summary ? input.summary.trim() : review.managerSummary,
        rating: input.status === 'COMPLETE' && input.rating ? input.rating : review.rating,
        completedAt: input.status === 'COMPLETE' ? new Date() : null,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'PERFORMANCE_REVIEW_UPDATED',
        resourceType: 'PerformanceReview',
        resourceId: id,
        metadata: { from: review.status, status: input.status },
      },
    });
    return updated;
  }
  courses(auth: AuthContext, selfOnly = false) {
    return this.prisma.course.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(selfOnly
          ? { OR: [{ status: 'PUBLISHED' as const }, { enrollments: { some: { employeeId: auth.employeeId } } }] }
          : this.isHr(auth)
            ? {}
            : { status: 'PUBLISHED' as const }),
      },
      include: { enrollments: { where: { employeeId: auth.employeeId } } },
      orderBy: { title: 'asc' },
    });
  }
  async createCourse(auth: AuthContext, input: CreateCourseDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    return this.prisma.course.create({
      data: {
        organizationId: auth.organizationId,
        title: input.title.trim(),
        description: input.description.trim(),
        durationMinutes: input.durationMinutes,
        status: input.status,
      },
    });
  }
  async updateCourse(auth: AuthContext, id: string, input: UpdateCourseDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('Organization HR access is required');
    if (!(await this.prisma.course.findFirst({ where: { id, organizationId: auth.organizationId } })))
      throw new NotFoundException('Course not found');
    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        title: input.title?.trim(),
        description: input.description?.trim(),
        durationMinutes: input.durationMinutes,
        status: input.status,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'COURSE_UPDATED',
        resourceType: 'Course',
        resourceId: id,
        metadata: { status: updated.status },
      },
    });
    return updated;
  }
  async enroll(auth: AuthContext, input: EnrollDto) {
    const employeeId = input.employeeId ?? auth.employeeId;
    if (employeeId !== auth.employeeId && !this.isHr(auth))
      throw new ForbiddenException('Only HR can enroll another employee');
    const [course, employee] = await Promise.all([
      this.prisma.course.findFirst({
        where: { id: input.courseId, organizationId: auth.organizationId, status: { not: 'ARCHIVED' } },
      }),
      this.prisma.employee.findFirst({ where: { id: employeeId, organizationId: auth.organizationId } }),
    ]);
    if (!course || (employeeId === auth.employeeId && !this.isHr(auth) && course.status !== 'PUBLISHED'))
      throw new NotFoundException('Course not found');
    if (!employee) throw new NotFoundException('Employee not found');
    return this.prisma.courseEnrollment.upsert({
      where: {
        organizationId_courseId_employeeId: { organizationId: auth.organizationId, courseId: course.id, employeeId },
      },
      update: {},
      create: { organizationId: auth.organizationId, courseId: course.id, employeeId },
    });
  }
  async updateEnrollment(auth: AuthContext, id: string, input: UpdateEnrollmentDto) {
    const enrollment = await this.prisma.courseEnrollment.findFirst({
      where: { id, organizationId: auth.organizationId },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    if (enrollment.employeeId !== auth.employeeId && !this.isHr(auth))
      throw new ForbiddenException('Enrollment is outside your scope');
    return this.prisma.courseEnrollment.update({
      where: { id },
      data: {
        progress: input.progress,
        status: input.progress === 100 ? 'COMPLETE' : input.progress > 0 ? 'IN_PROGRESS' : 'ENROLLED',
        completedAt: input.progress === 100 ? new Date() : null,
      },
    });
  }
}
