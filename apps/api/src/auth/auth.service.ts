import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ActivateDto, LoginDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}
  private digest(token: string) { return createHash('sha256').update(token).digest('hex'); }

  async login(input: LoginDto, metadata: { ipAddress?: string; userAgent?: string } = {}) {
    const organization = await this.prisma.organization.findUnique({ where: { slug: input.organizationSlug.trim().toLowerCase() } });
    if (!organization || organization.status !== 'ACTIVE') throw new UnauthorizedException('Invalid organization or credentials');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: organization.id, email: input.email.trim().toLowerCase() } },
      include: { employee: true, assignments: true },
    });
    if (!user?.passwordHash || !user.employee || user.status !== 'ACTIVE' || !(await verify(user.passwordHash, input.password))) {
      throw new UnauthorizedException('Invalid organization or credentials');
    }
    const token = randomBytes(48).toString('base64url');
    const ttlDays = Number(process.env.SESSION_TTL_DAYS ?? 7);
    const session = await this.prisma.session.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        tokenHash: this.digest(token),
        expiresAt: new Date(Date.now() + ttlDays * 86_400_000),
        ipAddress: metadata.ipAddress?.slice(0, 100),
        userAgent: metadata.userAgent?.slice(0, 500),
      },
    });
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.prisma.auditLog.create({ data: { organizationId: organization.id, actorUserId: user.id, action: 'LOGIN', resourceType: 'Session', resourceId: session.id } });
    return { token, expiresAt: session.expiresAt, user: this.serializeUser(organization.slug, user) };
  }

  async activate(input: ActivateDto) {
    const invitation = await this.prisma.invitation.findUnique({ where: { tokenHash: this.digest(input.token) } });
    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt <= new Date()) throw new BadRequestException('Activation link is invalid or expired');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: invitation.organizationId, email: invitation.email } },
    });
    if (!user) throw new BadRequestException('Invitation account is unavailable');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hash(input.password), status: 'ACTIVE' } }),
      this.prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'ACCEPTED', acceptedAt: new Date() } }),
      this.prisma.auditLog.create({ data: { organizationId: invitation.organizationId, actorUserId: user.id, action: 'ACCOUNT_ACTIVATED', resourceType: 'User', resourceId: user.id } }),
    ]);
    return { message: 'Account activated. You can now log in.' };
  }

  async logout(sessionId: string) { await this.prisma.session.deleteMany({ where: { id: sessionId } }); }

  async sessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.session.findMany({ where: { userId, expiresAt: { gt: new Date() } }, select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ipAddress: true, userAgent: true }, orderBy: { lastSeenAt: 'desc' } });
    return sessions.map((session) => ({ ...session, current: session.id === currentSessionId }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.prisma.session.deleteMany({ where: { id: sessionId, userId } });
    if (!result.count) throw new BadRequestException('Session was not found');
    return { revoked: true };
  }

  serializeUser(organizationSlug: string, user: { id: string; organizationId: string; email: string; employee: { id: string; firstName: string; lastName: string } | null; assignments: Array<{ role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE'; scope: 'SELF' | 'DIRECT_REPORTS' | 'DEPARTMENT' | 'ORGANIZATION'; departmentId: string | null }> }) {
    return {
      id: user.id,
      organizationId: user.organizationId,
      organizationSlug,
      email: user.email,
      employeeId: user.employee?.id,
      displayName: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email,
      roles: user.assignments,
    };
  }
}
