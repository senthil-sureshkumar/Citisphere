import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApplicationDto, CreateJobDto, UpdateApplicationStageDto } from './recruitment.dto';

@Injectable()
export class RecruitmentService {
  constructor(private readonly prisma: PrismaService) {}
  private canManage(auth: AuthContext) { return auth.roles.some((item) => item.role === 'HR' && item.scope === 'ORGANIZATION'); }
  private departmentScope(auth: AuthContext) { return auth.roles.find((item) => item.role === 'EXECUTIVE' && item.scope === 'DEPARTMENT')?.departmentId; }
  jobs(auth: AuthContext) {
    const departmentId = this.departmentScope(auth);
    return this.prisma.jobOpening.findMany({ where: { organizationId: auth.organizationId, ...(this.canManage(auth) ? {} : departmentId ? { departmentId } : { id: '__none__' }) }, include: { department: true, _count: { select: { applications: true } } }, orderBy: { createdAt: 'desc' } });
  }
  applications(auth: AuthContext) {
    const departmentId = this.departmentScope(auth);
    return this.prisma.jobApplication.findMany({ where: { organizationId: auth.organizationId, ...(this.canManage(auth) ? {} : departmentId ? { jobOpening: { departmentId } } : { id: '__none__' }) }, include: { candidate: true, jobOpening: { select: { id: true, title: true, departmentId: true } } }, orderBy: { appliedAt: 'desc' } });
  }
  async createJob(auth: AuthContext, input: CreateJobDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    if (input.departmentId && !await this.prisma.department.findFirst({ where: { id: input.departmentId, organizationId: auth.organizationId } })) throw new NotFoundException('Department not found');
    const job = await this.prisma.jobOpening.create({ data: { organizationId: auth.organizationId, departmentId: input.departmentId || null, title: input.title.trim(), description: input.description.trim(), location: input.location.trim(), employmentType: input.employmentType.trim(), status: input.status, createdByUserId: auth.userId } });
    await this.prisma.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'JOB_OPENING_CREATED', resourceType: 'JobOpening', resourceId: job.id, metadata: { title: job.title } } });
    return job;
  }
  async createApplication(auth: AuthContext, input: CreateApplicationDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const job = await this.prisma.jobOpening.findFirst({ where: { id: input.jobOpeningId, organizationId: auth.organizationId } });
    if (!job) throw new NotFoundException('Job opening not found');
    const email = input.email.trim().toLowerCase();
    const candidate = await this.prisma.candidate.upsert({ where: { organizationId_email: { organizationId: auth.organizationId, email } }, update: { firstName: input.firstName.trim(), lastName: input.lastName.trim(), phone: input.phone?.trim() || null, source: input.source.trim() }, create: { organizationId: auth.organizationId, firstName: input.firstName.trim(), lastName: input.lastName.trim(), email, phone: input.phone?.trim() || null, source: input.source.trim() } });
    if (await this.prisma.jobApplication.findUnique({ where: { organizationId_jobOpeningId_candidateId: { organizationId: auth.organizationId, jobOpeningId: job.id, candidateId: candidate.id } } })) throw new ConflictException('This candidate already has an application for the job');
    const application = await this.prisma.jobApplication.create({ data: { organizationId: auth.organizationId, jobOpeningId: job.id, candidateId: candidate.id, note: input.note?.trim() || null }, include: { candidate: true, jobOpening: true } });
    await this.prisma.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'JOB_APPLICATION_CREATED', resourceType: 'JobApplication', resourceId: application.id, metadata: { candidateId: candidate.id, jobOpeningId: job.id } } });
    return application;
  }
  async updateStage(auth: AuthContext, id: string, input: UpdateApplicationStageDto) {
    if (!this.canManage(auth)) throw new ForbiddenException('Organization HR access is required');
    const application = await this.prisma.jobApplication.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!application) throw new NotFoundException('Application not found');
    const updated = await this.prisma.jobApplication.update({ where: { id }, data: { stage: input.stage, note: input.note?.trim() || application.note } });
    await this.prisma.auditLog.create({ data: { organizationId: auth.organizationId, actorUserId: auth.userId, action: 'APPLICATION_STAGE_CHANGED', resourceType: 'JobApplication', resourceId: id, metadata: { from: application.stage, to: input.stage } } });
    return updated;
  }
}
