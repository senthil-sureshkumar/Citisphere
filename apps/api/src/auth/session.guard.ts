import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { IS_PUBLIC } from '../common/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<Request>();
    const cookieName = process.env.SESSION_COOKIE_NAME ?? 'citisphere_session';
    const token: unknown = request.cookies?.[cookieName];
    if (typeof token !== 'string' || !token) throw new UnauthorizedException('Authentication required');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        organization: { select: { slug: true, status: true } },
        user: { include: { employee: true, assignments: true } },
      },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      session.organization.status !== 'ACTIVE' ||
      session.user.status !== 'ACTIVE' ||
      !session.user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(session.user.employee.status)
    ) {
      throw new UnauthorizedException('Session is invalid or expired');
    }
    request.auth = {
      sessionId: session.id,
      userId: session.userId,
      organizationId: session.organizationId,
      organizationSlug: session.organization.slug,
      employeeId: session.user.employee.id,
      departmentId: session.user.employee.departmentId,
      displayName: `${session.user.employee.firstName} ${session.user.employee.lastName}`,
      email: session.user.email,
      roles: session.user.assignments.map((entry) => ({
        role: entry.role,
        scope: entry.scope,
        departmentId: entry.departmentId,
      })),
    };
    if (session.lastSeenAt.getTime() < Date.now() - 5 * 60_000) {
      void this.prisma.session
        .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }
    return true;
  }
}
