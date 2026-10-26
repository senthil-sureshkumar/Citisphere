import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceRequestDto, UpdateServiceRequestDto } from './service-requests.dto';

@Injectable()
export class ServiceRequestsService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'HR');
  }

  list(auth: AuthContext, selfOnly = false) {
    return this.prisma.serviceRequest.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(this.isHr(auth) && !selfOnly ? {} : { requesterUserId: auth.userId }),
      },
      include: {
        requester: {
          select: { id: true, email: true, employee: { select: { firstName: true, lastName: true, jobTitle: true } } },
        },
        assignee: { select: { id: true, email: true, employee: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(auth: AuthContext, input: CreateServiceRequestDto) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.create({
        data: {
          organizationId: auth.organizationId,
          requesterUserId: auth.userId,
          category: input.category.trim(),
          subject: input.subject.trim(),
          description: input.description.trim(),
          priority: input.priority,
        },
      });
      const hrUsers = await tx.user.findMany({
        where: { organizationId: auth.organizationId, status: 'ACTIVE', assignments: { some: { role: 'HR' } } },
        select: { id: true },
      });
      if (hrUsers.length)
        await tx.notification.createMany({
          data: hrUsers.map((user) => ({
            organizationId: auth.organizationId,
            userId: user.id,
            title: 'New employee request',
            body: `${auth.displayName} submitted “${request.subject}”.`,
            href: '/workspace/requests',
          })),
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'SERVICE_REQUEST_CREATED',
          resourceType: 'ServiceRequest',
          resourceId: request.id,
          metadata: { category: request.category, priority: request.priority },
        },
      });
      return request;
    });
  }

  async update(auth: AuthContext, id: string, input: UpdateServiceRequestDto) {
    const request = await this.prisma.serviceRequest.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!request) throw new NotFoundException('Service request not found');
    const hr = this.isHr(auth);
    if (!hr && !(request.requesterUserId === auth.userId && request.status === 'RESOLVED' && input.status === 'CLOSED'))
      throw new ForbiddenException('Only HR can manage this request');
    if (['RESOLVED', 'CLOSED'].includes(input.status) && !input.resolutionNote?.trim() && !request.resolutionNote)
      throw new BadRequestException('Add a resolution note before resolving or closing the request');
    if (input.assigneeUserId) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: input.assigneeUserId, organizationId: auth.organizationId, status: 'ACTIVE' },
      });
      if (!assignee) throw new NotFoundException('Assignee not found');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.update({
        where: { id },
        data: {
          status: input.status,
          assigneeUserId: hr
            ? (input.assigneeUserId ?? request.assigneeUserId ?? (input.status === 'IN_PROGRESS' ? auth.userId : null))
            : request.assigneeUserId,
          resolutionNote: input.resolutionNote?.trim() || request.resolutionNote,
          resolvedAt:
            input.status === 'RESOLVED'
              ? new Date()
              : input.status === 'OPEN' || input.status === 'IN_PROGRESS'
                ? null
                : request.resolvedAt,
        },
      });
      if (request.requesterUserId !== auth.userId)
        await tx.notification.create({
          data: {
            organizationId: auth.organizationId,
            userId: request.requesterUserId,
            title: `Request ${input.status.toLowerCase().replaceAll('_', ' ')}`,
            body: `“${request.subject}” was updated by ${auth.displayName}.`,
            href: '/workspace/requests',
          },
        });
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'SERVICE_REQUEST_UPDATED',
          resourceType: 'ServiceRequest',
          resourceId: id,
          reason: input.resolutionNote?.trim() || null,
          metadata: { from: request.status, to: input.status },
        },
      });
      return updated;
    });
  }
}
