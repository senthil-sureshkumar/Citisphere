import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActivateDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  MfaPreferenceDto,
  ResetPasswordDto,
  VerifyMfaDto,
} from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}
  private digest(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  async login(input: LoginDto, metadata: { ipAddress?: string; userAgent?: string } = {}) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: input.organizationSlug.trim().toLowerCase() },
    });
    if (!organization || organization.status !== 'ACTIVE')
      throw new UnauthorizedException('Invalid organization or credentials');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: organization.id, email: input.email.trim().toLowerCase() } },
      include: { employee: true, assignments: true },
    });
    if (user?.lockedUntil && user.lockedUntil > new Date())
      throw new UnauthorizedException('Account temporarily locked. Try again later or reset your password');
    if (
      !user?.passwordHash ||
      !user.employee ||
      user.status !== 'ACTIVE' ||
      !(await verify(user.passwordHash, input.password))
    ) {
      if (user) {
        const failures = user.failedLoginAttempts + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: failures >= 5 ? 0 : failures,
            lockedUntil: failures >= 5 ? new Date(Date.now() + 15 * 60_000) : null,
          },
        });
      }
      throw new UnauthorizedException('Invalid organization or credentials');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    if (user.mfaEnabled) {
      const challengeToken = randomBytes(32).toString('base64url');
      const code = String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, '0');
      const expiresAt = new Date(Date.now() + 10 * 60_000);
      await this.prisma.$transaction([
        this.prisma.mfaChallenge.deleteMany({ where: { userId: user.id, usedAt: null } }),
        this.prisma.mfaChallenge.create({
          data: {
            organizationId: organization.id,
            userId: user.id,
            challengeTokenHash: this.digest(challengeToken),
            codeHash: this.digest(`${challengeToken}:${code}`),
            expiresAt,
          },
        }),
        this.prisma.emailOutbox.create({
          data: {
            organizationId: organization.id,
            recipient: user.email,
            template: 'LOGIN_VERIFICATION',
            subject: 'Your CitiSphere verification code',
            payload: {
              firstName: user.employee.firstName,
              organizationName: organization.name,
              code,
              expiresInMinutes: 10,
            },
          },
        }),
        this.prisma.auditLog.create({
          data: {
            organizationId: organization.id,
            actorUserId: user.id,
            action: 'MFA_CHALLENGE_CREATED',
            resourceType: 'User',
            resourceId: user.id,
          },
        }),
      ]);
      return { mfaRequired: true as const, challengeToken, expiresAt };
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
    await this.prisma.auditLog.create({
      data: {
        organizationId: organization.id,
        actorUserId: user.id,
        action: 'LOGIN',
        resourceType: 'Session',
        resourceId: session.id,
      },
    });
    return { token, expiresAt: session.expiresAt, user: this.serializeUser(organization.slug, user) };
  }

  async verifyMfa(input: VerifyMfaDto, metadata: { ipAddress?: string; userAgent?: string } = {}) {
    const challenge = await this.prisma.mfaChallenge.findUnique({
      where: { challengeTokenHash: this.digest(input.challengeToken) },
      include: { user: { include: { employee: true, assignments: true, organization: true } } },
    });
    if (!challenge || challenge.usedAt || challenge.expiresAt <= new Date() || challenge.attempts >= 5)
      throw new UnauthorizedException('Verification code is invalid or expired');
    const expectedCodeHash = Buffer.from(challenge.codeHash, 'hex');
    const submittedCodeHash = Buffer.from(this.digest(`${input.challengeToken}:${input.code}`), 'hex');
    if (!timingSafeEqual(expectedCodeHash, submittedCodeHash)) {
      await this.prisma.mfaChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('Verification code is invalid or expired');
    }
    const token = randomBytes(48).toString('base64url');
    const ttlDays = Number(process.env.SESSION_TTL_DAYS ?? 7);
    const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);
    const session = await this.prisma.$transaction(async (tx) => {
      await tx.mfaChallenge.update({ where: { id: challenge.id }, data: { usedAt: new Date() } });
      const created = await tx.session.create({
        data: {
          organizationId: challenge.organizationId,
          userId: challenge.userId,
          tokenHash: this.digest(token),
          expiresAt,
          ipAddress: metadata.ipAddress?.slice(0, 100),
          userAgent: metadata.userAgent?.slice(0, 500),
        },
      });
      await tx.user.update({ where: { id: challenge.userId }, data: { lastLoginAt: new Date() } });
      await tx.auditLog.create({
        data: {
          organizationId: challenge.organizationId,
          actorUserId: challenge.userId,
          action: 'MFA_LOGIN_VERIFIED',
          resourceType: 'Session',
          resourceId: created.id,
        },
      });
      return created;
    });
    return {
      token,
      expiresAt: session.expiresAt,
      user: this.serializeUser(challenge.user.organization.slug, challenge.user),
    };
  }

  async activate(input: ActivateDto) {
    const invitation = await this.prisma.invitation.findUnique({ where: { tokenHash: this.digest(input.token) } });
    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt <= new Date())
      throw new BadRequestException('Activation link is invalid or expired');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: invitation.organizationId, email: invitation.email } },
    });
    if (!user) throw new BadRequestException('Invitation account is unavailable');
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hash(input.password), status: 'ACTIVE' },
      }),
      this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId: invitation.organizationId,
          actorUserId: user.id,
          action: 'ACCOUNT_ACTIVATED',
          resourceType: 'User',
          resourceId: user.id,
        },
      }),
    ]);
    return { message: 'Account activated. You can now log in.' };
  }

  async invitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.digest(token) },
      include: { organization: { select: { name: true, primaryColor: true } } },
    });
    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt <= new Date())
      throw new BadRequestException('Activation link is invalid or expired');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: invitation.organizationId, email: invitation.email } },
      include: { employee: true },
    });
    return {
      email: invitation.email,
      firstName: user?.employee?.firstName ?? '',
      organization: invitation.organization,
      expiresAt: invitation.expiresAt,
    };
  }

  async forgotPassword(input: ForgotPasswordDto) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: input.organizationSlug.trim().toLowerCase() },
    });
    const generic = { message: 'If that account exists, a secure password reset link has been queued.' };
    if (!organization || organization.status !== 'ACTIVE') return generic;
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: organization.id, email: input.email.trim().toLowerCase() } },
      include: { employee: true },
    });
    if (!user || user.status !== 'ACTIVE' || !user.passwordHash) return generic;
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.digest(token);
    const webOrigin = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',')[0]!.trim();
    const resetUrl = `${webOrigin}/#reset-password/${token}`;
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      }),
      this.prisma.emailOutbox.create({
        data: {
          organizationId: organization.id,
          recipient: user.email,
          template: 'PASSWORD_RESET',
          subject: 'Reset your CitiSphere password',
          payload: {
            firstName: user.employee?.firstName || 'there',
            organizationName: organization.name,
            resetUrl,
            expiresInMinutes: 30,
          },
        },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId: organization.id,
          actorUserId: user.id,
          action: 'PASSWORD_RESET_REQUESTED',
          resourceType: 'User',
          resourceId: user.id,
        },
      }),
    ]);
    return { ...generic, resetUrl: process.env.NODE_ENV === 'production' ? undefined : resetUrl };
  }

  async resetPassword(input: ResetPasswordDto) {
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: this.digest(input.token) } });
    if (!record || record.usedAt || record.expiresAt <= new Date())
      throw new BadRequestException('Password reset link is invalid or expired');
    const passwordHash = await hash(input.password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash, status: 'ACTIVE' } }),
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.session.deleteMany({ where: { userId: record.userId } }),
      this.prisma.auditLog.create({
        data: {
          organizationId: record.organizationId,
          actorUserId: record.userId,
          action: 'PASSWORD_RESET_COMPLETED',
          resourceType: 'User',
          resourceId: record.userId,
        },
      }),
    ]);
    return { message: 'Password updated. Sign in again on all devices.' };
  }

  async logout(sessionId: string) {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  async sessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ipAddress: true, userAgent: true },
      orderBy: { lastSeenAt: 'desc' },
    });
    return sessions.map((session) => ({ ...session, current: session.id === currentSessionId }));
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.prisma.session.deleteMany({ where: { id: sessionId, userId } });
    if (!result.count) throw new BadRequestException('Session was not found');
    return { revoked: true };
  }

  async changePassword(userId: string, organizationId: string, currentSessionId: string, input: ChangePasswordDto) {
    if (input.currentPassword === input.newPassword)
      throw new BadRequestException('Choose a password you have not already used');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.passwordHash || !(await verify(user.passwordHash, input.currentPassword)))
      throw new UnauthorizedException('Current password is incorrect');
    const passwordHash = await hash(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.session.deleteMany({ where: { userId, id: { not: currentSessionId } } }),
      this.prisma.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'PASSWORD_CHANGED',
          resourceType: 'User',
          resourceId: userId,
        },
      }),
    ]);
    return { message: 'Password changed. Other signed-in devices were securely disconnected.' };
  }

  async mfaStatus(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { mfaEnabled: true } });
    return user;
  }

  async setMfa(userId: string, organizationId: string, input: MfaPreferenceDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { employee: true, organization: true },
    });
    if (!user?.passwordHash || !(await verify(user.passwordHash, input.currentPassword)))
      throw new UnauthorizedException('Current password is incorrect');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: input.enabled } }),
      this.prisma.mfaChallenge.deleteMany({ where: { userId, usedAt: null } }),
      this.prisma.emailOutbox.create({
        data: {
          organizationId,
          recipient: user.email,
          template: 'SECURITY_NOTICE',
          subject: `CitiSphere email verification ${input.enabled ? 'enabled' : 'disabled'}`,
          payload: {
            firstName: user.employee?.firstName ?? 'there',
            organizationName: user.organization.name,
            action: `Email verification was ${input.enabled ? 'enabled' : 'disabled'} for your account.`,
          },
        },
      }),
      this.prisma.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: input.enabled ? 'MFA_ENABLED' : 'MFA_DISABLED',
          resourceType: 'User',
          resourceId: userId,
        },
      }),
    ]);
    return { mfaEnabled: input.enabled };
  }

  serializeUser(
    organizationSlug: string,
    user: {
      id: string;
      organizationId: string;
      email: string;
      employee: { id: string; firstName: string; lastName: string } | null;
      assignments: Array<{
        role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
        scope: 'SELF' | 'DIRECT_REPORTS' | 'DEPARTMENT' | 'ORGANIZATION';
        departmentId: string | null;
      }>;
    },
  ) {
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
