import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { AuthContext } from '../auth/auth.types';
import {
  hasOrganizationHrAccess,
  requireOrganizationHr,
  resolveOrganizationalAccess,
} from '../auth/organization-scope';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePulseDto, RespondPulseDto, UpdatePulseDto } from './engagement.dto';

@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}
  private respondentHash(auth: AuthContext, pulseId: string) {
    const configured = this.config.get<string>('ENGAGEMENT_ANONYMITY_SECRET');
    if (process.env.NODE_ENV === 'production' && (!configured || configured.length < 32))
      throw new Error('ENGAGEMENT_ANONYMITY_SECRET must contain at least 32 characters');
    const secret = configured || 'local-only-engagement-secret';
    return createHash('sha256').update(`${secret}:${auth.organizationId}:${pulseId}:${auth.userId}`).digest('hex');
  }

  async list(auth: AuthContext) {
    const pulses = await this.prisma.engagementPulse.findMany({
      where: {
        organizationId: auth.organizationId,
        ...(hasOrganizationHrAccess(auth) ? {} : { status: { in: ['OPEN', 'CLOSED'] } }),
      },
      include: { _count: { select: { responses: true } } },
      orderBy: { closesAt: 'desc' },
    });
    const hashes = pulses.map((pulse) => this.respondentHash(auth, pulse.id));
    const responses = hashes.length
      ? await this.prisma.engagementResponse.findMany({
          where: { organizationId: auth.organizationId, respondentHash: { in: hashes } },
          select: { pulseId: true },
        })
      : [];
    const responded = new Set(responses.map((response) => response.pulseId));
    const canViewAnalytics = auth.roles.some((assignment) => ['HR', 'EXECUTIVE'].includes(assignment.role));
    return pulses.map((pulse) => {
      const responseState = { responded: responded.has(pulse.id) };
      if (canViewAnalytics) return { ...pulse, ...responseState };
      const { _count: _responseCount, ...employeePulse } = pulse;
      return { ...employeePulse, ...responseState };
    });
  }

  async create(auth: AuthContext, input: CreatePulseDto) {
    requireOrganizationHr(auth);
    const opensAt = new Date(input.opensAt);
    const closesAt = new Date(input.closesAt);
    if (closesAt <= opensAt) throw new BadRequestException('Close date must be after the open date');
    const pulse = await this.prisma.engagementPulse.create({
      data: {
        organizationId: auth.organizationId,
        createdByUserId: auth.userId,
        title: input.title.trim(),
        question: input.question.trim(),
        opensAt,
        closesAt,
        minimumResponses: input.minimumResponses,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'ENGAGEMENT_PULSE_CREATED',
        resourceType: 'EngagementPulse',
        resourceId: pulse.id,
        metadata: { minimumResponses: pulse.minimumResponses },
      },
    });
    return pulse;
  }

  async update(auth: AuthContext, id: string, input: UpdatePulseDto) {
    requireOrganizationHr(auth);
    const pulse = await this.prisma.engagementPulse.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!pulse) throw new NotFoundException('Engagement pulse not found');
    if (pulse.status === 'CLOSED') throw new BadRequestException('Closed pulses cannot be reopened');
    const updated = await this.prisma.engagementPulse.update({ where: { id }, data: { status: input.status } });
    await this.prisma.auditLog.create({
      data: {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: `ENGAGEMENT_PULSE_${input.status}`,
        resourceType: 'EngagementPulse',
        resourceId: id,
      },
    });
    return updated;
  }

  async respond(auth: AuthContext, id: string, input: RespondPulseDto) {
    const pulse = await this.prisma.engagementPulse.findFirst({ where: { id, organizationId: auth.organizationId } });
    if (!pulse) throw new NotFoundException('Engagement pulse not found');
    const now = new Date();
    if (pulse.status !== 'OPEN' || now < pulse.opensAt || now > pulse.closesAt)
      throw new BadRequestException('This engagement pulse is not accepting responses');
    try {
      await this.prisma.engagementResponse.create({
        data: {
          organizationId: auth.organizationId,
          pulseId: id,
          departmentId: auth.departmentId,
          respondentHash: this.respondentHash(auth, id),
          score: input.score,
          comment: input.comment?.trim() || null,
        },
      });
    } catch {
      throw new ConflictException('You have already responded to this pulse');
    }
    return { submitted: true, anonymous: true };
  }

  async analytics(auth: AuthContext, id: string) {
    const access = resolveOrganizationalAccess(auth, ['HR', 'EXECUTIVE']);
    const departmentId = access.kind === 'DEPARTMENT' ? access.departmentId : undefined;
    const pulse = await this.prisma.engagementPulse.findFirst({
      where: { id, organizationId: auth.organizationId },
      include: {
        responses: {
          where: departmentId ? { departmentId } : undefined,
          select: { score: true, comment: true },
        },
      },
    });
    if (!pulse) throw new NotFoundException('Engagement pulse not found');
    const count = pulse.responses.length;
    if (count < pulse.minimumResponses)
      return {
        pulseId: id,
        responseCount: count,
        minimumResponses: pulse.minimumResponses,
        available: false,
        message: `${pulse.minimumResponses - count} more responses are required to protect anonymity.`,
      };
    const distribution = [1, 2, 3, 4, 5].map((score) => ({
      score,
      count: pulse.responses.filter((response) => response.score === score).length,
    }));
    const average = Number((pulse.responses.reduce((sum, response) => sum + response.score, 0) / count).toFixed(2));
    return {
      pulseId: id,
      responseCount: count,
      minimumResponses: pulse.minimumResponses,
      available: true,
      average,
      distribution,
      comments:
        count >= Math.max(5, pulse.minimumResponses)
          ? pulse.responses.map((response) => response.comment).filter(Boolean)
          : [],
    };
  }
}
