import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePolicyDto } from './policies.dto';

@Injectable()
export class PoliciesService {
  constructor(private readonly prisma: PrismaService) {}
  private isHr(auth: AuthContext) {
    return auth.roles.some((entry) => entry.role === 'HR');
  }

  list(auth: AuthContext) {
    return this.prisma.companyPolicy.findMany({
      where: { organizationId: auth.organizationId, ...(this.isHr(auth) ? {} : { status: 'PUBLISHED' }) },
      include: {
        acknowledgements: { where: { userId: auth.userId }, select: { acknowledgedAt: true } },
        _count: { select: { acknowledgements: true } },
      },
      orderBy: [{ status: 'asc' }, { publishedAt: 'desc' }, { updatedAt: 'desc' }],
    });
  }

  async create(auth: AuthContext, input: CreatePolicyDto) {
    if (!this.isHr(auth)) throw new ForbiddenException('HR access is required to create policies');
    const code = input.code.trim().toUpperCase();
    const latest = await this.prisma.companyPolicy.findFirst({
      where: { organizationId: auth.organizationId, code },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const policy = await this.prisma.companyPolicy.create({
      data: {
        organizationId: auth.organizationId,
        createdByUserId: auth.userId,
        code,
        title: input.title.trim(),
        summary: input.summary.trim(),
        content: input.content.trim(),
        version: (latest?.version ?? 0) + 1,
        requiresAcknowledgement: input.requiresAcknowledgement,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'POLICY_DRAFT_CREATED',
        resourceType: 'CompanyPolicy',
        resourceId: policy.id,
        metadata: { code, version: policy.version },
      },
    });
    return policy;
  }

  async publish(auth: AuthContext, id: string) {
    if (!this.isHr(auth)) throw new ForbiddenException('HR access is required to publish policies');
    const policy = await this.prisma.companyPolicy.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!policy) throw new NotFoundException('Policy not found');
    if (policy.status !== 'DRAFT') throw new BadRequestException('Only draft policies can be published');
    return this.prisma.$transaction(async (tx) => {
      await tx.companyPolicy.updateMany({
        where: { organizationId: auth.organizationId, code: policy.code, status: 'PUBLISHED' },
        data: { status: 'ARCHIVED' },
      });
      const published = await tx.companyPolicy.update({
        where: { id },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      if (policy.requiresAcknowledgement) {
        const users = await tx.user.findMany({
          where: { organizationId: auth.organizationId, status: 'ACTIVE' },
          select: { id: true },
        });
        if (users.length)
          await tx.notification.createMany({
            data: users.map((user) => ({
              organizationId: auth.organizationId,
              userId: user.id,
              title: 'Policy acknowledgement required',
              body: `${policy.title} version ${policy.version} is ready for review.`,
              href: '/workspace/policies',
            })),
          });
      }
      await tx.auditLog.create({
        data: {
          organizationId: auth.organizationId,
          actorUserId: auth.userId,
          action: 'POLICY_PUBLISHED',
          resourceType: 'CompanyPolicy',
          resourceId: id,
          metadata: { code: policy.code, version: policy.version },
        },
      });
      return published;
    });
  }

  async acknowledge(auth: AuthContext, id: string) {
    const policy = await this.prisma.companyPolicy.findFirst({
      where: { id, organizationId: auth.organizationId, status: 'PUBLISHED' },
    });
    if (!policy) throw new NotFoundException('Published policy not found');
    const acknowledgement = await this.prisma.policyAcknowledgement.upsert({
      where: {
        organizationId_policyId_userId: { organizationId: auth.organizationId, policyId: id, userId: auth.userId },
      },
      update: {},
      create: { organizationId: auth.organizationId, policyId: id, userId: auth.userId },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'POLICY_ACKNOWLEDGED',
        resourceType: 'CompanyPolicy',
        resourceId: id,
        metadata: { version: policy.version },
      },
    });
    return acknowledgement;
  }
}
