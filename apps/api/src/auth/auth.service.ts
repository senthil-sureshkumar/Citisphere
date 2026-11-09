import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { OtpChallenge, Prisma } from '../generated/prisma/client';
import { workforceFactData } from '../insights/workforce-history.fact';
import { PrismaService } from '../prisma/prisma.service';
import {
  ActivateDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  MfaPreferenceDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyEmailOtpDto,
  VerifyMfaDto,
  VerifyPasswordResetOtpDto,
} from './auth.dto';
import { isProductionLike } from '../runtime-environment';

type OtpPurpose = 'LOGIN_VERIFICATION' | 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

const OTP_TTL_MS = 10 * 60_000;
const OTP_RESEND_COOLDOWN_MS = 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_GUESS_WINDOW_MS = 60 * 60_000;
const OTP_MAX_GUESSES_PER_WINDOW = 15;

const LOGIN_FAILURE_MESSAGE = 'Invalid organization or credentials';
const COOLDOWN_MESSAGE = 'Please wait before requesting another code';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  // Verified against when no real hash exists, so unknown accounts cost the same Argon2 time as real ones.
  private dummyPasswordHash?: Promise<string>;
  // Decoy challenges that were already resent. Stateless decoys cannot be "used", so remember them briefly.
  private readonly consumedDecoys = new Map<string, number>();
  private readonly fallbackDecoySecret = randomBytes(32).toString('hex');

  private async passwordMatches(passwordHash: string | null | undefined, password: string) {
    try {
      if (passwordHash) return await verify(passwordHash, password);
      this.dummyPasswordHash ??= hash(randomBytes(16).toString('hex'));
      await verify(await this.dummyPasswordHash, password);
    } catch {
      /* a malformed hash is treated as a mismatch */
    }
    return false;
  }

  private decoyMac(issuedAt: Buffer) {
    const secret = process.env.PLATFORM_TOKEN_SECRET || this.fallbackDecoySecret;
    return createHmac('sha256', secret).update('otp-decoy:').update(issuedAt).digest().subarray(0, 24);
  }

  // Same length and alphabet as a real challenge token (32 random bytes, base64url), but self-verifying.
  private createDecoyToken() {
    const issuedAt = Buffer.alloc(8);
    issuedAt.writeBigUInt64BE(BigInt(Date.now()));
    return Buffer.concat([issuedAt, this.decoyMac(issuedAt)]).toString('base64url');
  }

  private decoyIssuedAt(token: string) {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length !== 32) return null;
    const issuedAt = raw.subarray(0, 8);
    if (!timingSafeEqual(raw.subarray(8), this.decoyMac(issuedAt))) return null;
    return Number(issuedAt.readBigUInt64BE());
  }

  /**
   * Decoy challenges are handed out for unknown accounts. Resending one must look like resending a real challenge:
   * cooldown, expiry and single use. Returns null when the token is not a decoy.
   */
  private resendDecoy(token: string) {
    const issuedAt = this.decoyIssuedAt(token);
    if (issuedAt === null) return null;
    const now = Date.now();
    for (const [key, expiresAt] of this.consumedDecoys) if (expiresAt <= now) this.consumedDecoys.delete(key);
    const key = this.digest(token);
    if (now - issuedAt >= OTP_TTL_MS || this.consumedDecoys.has(key))
      throw new UnauthorizedException('Password reset challenge is invalid or expired');
    const retryAfterSeconds = Math.ceil(Math.max(0, issuedAt + OTP_RESEND_COOLDOWN_MS - now) / 1_000);
    if (retryAfterSeconds > 0)
      throw new HttpException({ message: COOLDOWN_MESSAGE, retryAfterSeconds }, HttpStatus.TOO_MANY_REQUESTS);
    this.consumedDecoys.set(key, issuedAt + OTP_TTL_MS);
    return {
      challengeToken: this.createDecoyToken(),
      expiresAt: new Date(now + OTP_TTL_MS),
      resendAvailableAt: new Date(now + OTP_RESEND_COOLDOWN_MS),
      message: 'A new password reset code has been queued.',
    };
  }
  private digest(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private codeHash(purpose: OtpPurpose, challengeToken: string, code: string) {
    return this.digest(`${purpose}:${challengeToken}:${code}`);
  }

  private otpEmail(purpose: OtpPurpose) {
    if (purpose === 'EMAIL_VERIFICATION')
      return { template: 'EMAIL_VERIFICATION', subject: 'Verify your CitiSphere email' };
    if (purpose === 'PASSWORD_RESET')
      return { template: 'PASSWORD_RESET_OTP', subject: 'Your CitiSphere password reset code' };
    return { template: 'LOGIN_VERIFICATION', subject: 'Your CitiSphere login verification code' };
  }

  private async issueOtp(input: {
    organizationId: string;
    userId: string;
    email: string;
    firstName: string;
    organizationName: string;
    purpose: OtpPurpose;
    enforceCooldown: boolean;
    resent?: boolean;
  }) {
    const now = new Date();
    const latest = await this.prisma.otpChallenge.findFirst({
      where: {
        organizationId: input.organizationId,
        userId: input.userId,
        purpose: input.purpose,
        usedAt: null,
      },
      orderBy: { lastSentAt: 'desc' },
    });
    if (input.enforceCooldown && latest) {
      const retryAfterSeconds = Math.ceil(
        Math.max(0, latest.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS - now.getTime()) / 1_000,
      );
      if (retryAfterSeconds > 0)
        throw new HttpException(
          { message: 'Please wait before requesting another code', retryAfterSeconds },
          HttpStatus.TOO_MANY_REQUESTS,
        );
    }

    // Requesting a new code must not refresh the guess budget: failed attempts count across recent challenges.
    const recentFailures = await this.prisma.otpChallenge.aggregate({
      where: {
        organizationId: input.organizationId,
        userId: input.userId,
        purpose: input.purpose,
        createdAt: { gt: new Date(now.getTime() - OTP_GUESS_WINDOW_MS) },
      },
      _sum: { attempts: true },
    });
    if ((recentFailures._sum?.attempts ?? 0) >= OTP_MAX_GUESSES_PER_WINDOW)
      throw new HttpException(
        {
          message: 'Too many incorrect codes. Please try again later.',
          retryAfterSeconds: OTP_GUESS_WINDOW_MS / 1_000,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const challengeToken = randomBytes(32).toString('base64url');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);
    const email = this.otpEmail(input.purpose);
    let challenge: OtpChallenge;
    try {
      challenge = await this.prisma.$transaction(async (tx) => {
        // Under a cooldown, never retire a challenge still inside it. A racing request's new challenge therefore
        // stays active, and this insert loses on the partial unique index (P2002), whichever commits first.
        await tx.otpChallenge.updateMany({
          where: {
            organizationId: input.organizationId,
            userId: input.userId,
            purpose: input.purpose,
            usedAt: null,
            ...(input.enforceCooldown ? { lastSentAt: { lte: new Date(now.getTime() - OTP_RESEND_COOLDOWN_MS) } } : {}),
          },
          data: { usedAt: now },
        });
        const created = await tx.otpChallenge.create({
          data: {
            organizationId: input.organizationId,
            userId: input.userId,
            purpose: input.purpose,
            challengeTokenHash: this.digest(challengeToken),
            codeHash: this.codeHash(input.purpose, challengeToken, code),
            expiresAt,
            maxAttempts: OTP_MAX_ATTEMPTS,
            lastSentAt: now,
          },
        });
        await tx.emailOutbox.create({
          data: {
            organizationId: input.organizationId,
            recipient: input.email,
            template: email.template,
            subject: email.subject,
            payload: {
              firstName: input.firstName,
              organizationName: input.organizationName,
              code,
              expiresInMinutes: OTP_TTL_MS / 60_000,
            },
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId: input.organizationId,
            actorUserId: input.userId,
            action: input.resent ? 'OTP_RESENT' : 'OTP_REQUESTED',
            resourceType: 'OtpChallenge',
            resourceId: created.id,
            metadata: { purpose: input.purpose },
          },
        });
        return created;
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        throw new HttpException(
          { message: 'Please wait before requesting another code', retryAfterSeconds: 1 },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      throw error;
    }
    return { challenge, challengeToken, expiresAt, resendAvailableAt };
  }

  private async validateOtp(
    input: VerifyMfaDto,
    expectedPurpose: OtpPurpose,
    binding?: { userId: string; organizationId: string },
  ) {
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { challengeTokenHash: this.digest(input.challengeToken) },
      include: { user: { include: { employee: true, assignments: true, organization: true } } },
    });
    const invalidBinding =
      binding && (challenge?.userId !== binding.userId || challenge?.organizationId !== binding.organizationId);
    if (
      !challenge ||
      invalidBinding ||
      challenge.purpose !== expectedPurpose ||
      challenge.usedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attempts >= challenge.maxAttempts
    )
      throw new UnauthorizedException('Verification code is invalid or expired');
    if (
      ['LOGIN_VERIFICATION', 'PASSWORD_RESET'].includes(expectedPurpose) &&
      (challenge.user.status !== 'ACTIVE' ||
        challenge.user.organization.status !== 'ACTIVE' ||
        !challenge.user.employee ||
        !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(challenge.user.employee.status))
    )
      throw new UnauthorizedException('Verification code is invalid or expired');

    // Claim the attempt before comparing, so a parallel burst cannot exceed the limit.
    const claimed = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, usedAt: null, attempts: { lt: challenge.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) throw new UnauthorizedException('Verification code is invalid or expired');

    const expectedCodeHash = Buffer.from(challenge.codeHash, 'hex');
    const submittedCodeHash = Buffer.from(this.codeHash(expectedPurpose, input.challengeToken, input.code), 'hex');
    if (!timingSafeEqual(expectedCodeHash, submittedCodeHash)) {
      if (challenge.attempts + 1 >= challenge.maxAttempts)
        await this.prisma.auditLog.create({
          data: {
            organizationId: challenge.organizationId,
            actorUserId: challenge.userId,
            action: 'OTP_VERIFICATION_BLOCKED',
            resourceType: 'OtpChallenge',
            resourceId: challenge.id,
            metadata: { purpose: expectedPurpose },
          },
        });
      throw new UnauthorizedException('Verification code is invalid or expired');
    }
    return challenge;
  }

  private async consumeOtp(tx: Prisma.TransactionClient, challenge: { id: string }) {
    // The attempt limit was already enforced when validateOtp claimed this attempt.
    const consumed = await tx.otpChallenge.updateMany({
      where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) throw new UnauthorizedException('Verification code is invalid or expired');
  }

  async login(input: LoginDto, metadata: { ipAddress?: string; userAgent?: string } = {}) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: input.organizationSlug.trim().toLowerCase() },
    });
    if (!organization || organization.status !== 'ACTIVE') {
      await this.passwordMatches(null, input.password);
      throw new UnauthorizedException(LOGIN_FAILURE_MESSAGE);
    }
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: organization.id, email: input.email.trim().toLowerCase() } },
      include: { employee: true, assignments: true },
    });
    // Always spend one Argon2 verification, and always answer with the same message, so neither timing nor wording
    // reveals whether the account exists, is locked, is suspended or has no password.
    const passwordOk = await this.passwordMatches(user?.passwordHash, input.password);
    const locked = !!user?.lockedUntil && user.lockedUntil > new Date();
    if (
      locked ||
      !user?.passwordHash ||
      !user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(user.employee.status) ||
      user.status !== 'ACTIVE' ||
      !passwordOk
    ) {
      // Guesses made while locked neither extend the lock nor count towards the next one.
      if (user && !locked) {
        const failures = user.failedLoginAttempts + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: failures >= 5 ? 0 : failures,
            lockedUntil: failures >= 5 ? new Date(Date.now() + 15 * 60_000) : null,
          },
        });
      }
      throw new UnauthorizedException(LOGIN_FAILURE_MESSAGE);
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    if (user.mfaEnabled) {
      const issued = await this.issueOtp({
        organizationId: organization.id,
        userId: user.id,
        email: user.email,
        firstName: user.employee.firstName,
        organizationName: organization.name,
        purpose: 'LOGIN_VERIFICATION',
        enforceCooldown: true,
      });
      return {
        mfaRequired: true as const,
        challengeToken: issued.challengeToken,
        expiresAt: issued.expiresAt,
        resendAvailableAt: issued.resendAvailableAt,
      };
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
    const challenge = await this.validateOtp(input, 'LOGIN_VERIFICATION');
    const token = randomBytes(48).toString('base64url');
    const ttlDays = Number(process.env.SESSION_TTL_DAYS ?? 7);
    const expiresAt = new Date(Date.now() + ttlDays * 86_400_000);
    const session = await this.prisma.$transaction(async (tx) => {
      await this.consumeOtp(tx, challenge);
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
          action: 'OTP_VERIFICATION_SUCCEEDED',
          resourceType: 'OtpChallenge',
          resourceId: challenge.id,
          metadata: { purpose: 'LOGIN_VERIFICATION' },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: challenge.organizationId,
          actorUserId: challenge.userId,
          action: 'MFA_LOGIN_VERIFIED',
          resourceType: 'Session',
          resourceId: created.id,
          metadata: { purpose: 'LOGIN_VERIFICATION' },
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

  async resendLoginOtp(input: ResendOtpDto) {
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { challengeTokenHash: this.digest(input.challengeToken) },
      include: { user: { include: { employee: true, organization: true } } },
    });
    if (
      !challenge ||
      challenge.purpose !== 'LOGIN_VERIFICATION' ||
      challenge.usedAt ||
      challenge.expiresAt <= new Date() ||
      !challenge.user.mfaEnabled ||
      challenge.user.status !== 'ACTIVE' ||
      challenge.user.organization.status !== 'ACTIVE' ||
      !challenge.user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(challenge.user.employee.status)
    )
      throw new UnauthorizedException('Verification challenge is invalid or expired');
    const issued = await this.issueOtp({
      organizationId: challenge.organizationId,
      userId: challenge.userId,
      email: challenge.user.email,
      firstName: challenge.user.employee?.firstName ?? 'there',
      organizationName: challenge.user.organization.name,
      purpose: 'LOGIN_VERIFICATION',
      enforceCooldown: true,
      resent: true,
    });
    return {
      mfaRequired: true as const,
      challengeToken: issued.challengeToken,
      expiresAt: issued.expiresAt,
      resendAvailableAt: issued.resendAvailableAt,
    };
  }

  async activate(input: ActivateDto) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.digest(input.token) },
      include: { organization: { select: { status: true } } },
    });
    if (
      !invitation ||
      invitation.organization.status !== 'ACTIVE' ||
      invitation.status !== 'PENDING' ||
      invitation.expiresAt <= new Date()
    )
      throw new BadRequestException('Activation link is invalid or expired');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: invitation.organizationId, email: invitation.email } },
      include: {
        employee: {
          include: { department: { select: { name: true } }, team: { select: { name: true } } },
        },
      },
    });
    if (!user?.employee || user.employee.status === 'OFFBOARDED' || user.status === 'SUSPENDED')
      throw new BadRequestException('Invitation account is unavailable');
    const employee = user.employee;
    const activatedAt = new Date();
    const passwordHash = await hash(input.password);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, status: 'PENDING', expiresAt: { gt: activatedAt } },
        data: { status: 'ACCEPTED', acceptedAt: activatedAt },
      });
      if (claimed.count !== 1) throw new BadRequestException('Activation link is invalid or expired');
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, status: 'ACTIVE', emailVerifiedAt: activatedAt },
      });
      if (employee.status === 'PREBOARDING' && employee.joinedAt <= activatedAt) {
        const activatedEmployee = await tx.employee.update({
          where: { id: employee.id },
          data: { status: 'ACTIVE' },
          include: { department: { select: { name: true } }, team: { select: { name: true } } },
        });
        const change = await tx.employeeChange.create({
          data: {
            organizationId: invitation.organizationId,
            employeeId: activatedEmployee.id,
            actorUserId: user.id,
            changeType: 'STATUS',
            reason: 'Account invitation activated',
            before: {
              status: employee.status,
              departmentId: employee.departmentId,
              teamId: employee.teamId,
            },
            after: {
              status: activatedEmployee.status,
              departmentId: activatedEmployee.departmentId,
              teamId: activatedEmployee.teamId,
            },
            effectiveAt: activatedAt,
          },
        });
        await tx.employeeWorkforceFact.create({
          data: workforceFactData({
            employee: activatedEmployee,
            previous: employee,
            eventType: 'STATUS_CHANGE',
            effectiveAt: activatedAt,
            source: 'INVITATION_ACTIVATION',
            sourceKey: `employee-change:${change.id}:activation`,
            recordedByUserId: user.id,
          }),
        });
      }
      await tx.auditLog.create({
        data: {
          organizationId: invitation.organizationId,
          actorUserId: user.id,
          action: 'ACCOUNT_ACTIVATED',
          resourceType: 'User',
          resourceId: user.id,
        },
      });
    });
    return { message: 'Account activated. You can now log in.' };
  }

  async invitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.digest(token) },
      include: { organization: { select: { name: true, primaryColor: true, status: true } } },
    });
    if (
      !invitation ||
      invitation.organization.status !== 'ACTIVE' ||
      invitation.status !== 'PENDING' ||
      invitation.expiresAt <= new Date()
    )
      throw new BadRequestException('Activation link is invalid or expired');
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: invitation.organizationId, email: invitation.email } },
      include: { employee: true },
    });
    return {
      email: invitation.email,
      firstName: user?.employee?.firstName ?? '',
      organization: {
        name: invitation.organization.name,
        primaryColor: invitation.organization.primaryColor,
      },
      expiresAt: invitation.expiresAt,
    };
  }

  async requestEmailVerification(userId: string, organizationId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId, status: 'ACTIVE' },
      include: { employee: true, organization: true },
    });
    if (!user) throw new UnauthorizedException('Authenticated account is unavailable');
    if (user.emailVerifiedAt)
      return { alreadyVerified: true, emailVerifiedAt: user.emailVerifiedAt, message: 'Email is already verified.' };
    const issued = await this.issueOtp({
      organizationId,
      userId,
      email: user.email,
      firstName: user.employee?.firstName ?? 'there',
      organizationName: user.organization.name,
      purpose: 'EMAIL_VERIFICATION',
      enforceCooldown: true,
    });
    return {
      alreadyVerified: false,
      challengeToken: issued.challengeToken,
      expiresAt: issued.expiresAt,
      resendAvailableAt: issued.resendAvailableAt,
      message: 'A verification code has been queued for delivery.',
    };
  }

  async resendEmailVerification(userId: string, organizationId: string, input: ResendOtpDto) {
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { challengeTokenHash: this.digest(input.challengeToken) },
      include: { user: { include: { employee: true, organization: true } } },
    });
    if (
      !challenge ||
      challenge.userId !== userId ||
      challenge.organizationId !== organizationId ||
      challenge.purpose !== 'EMAIL_VERIFICATION' ||
      challenge.usedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.user.emailVerifiedAt
    )
      throw new UnauthorizedException('Email verification challenge is invalid or expired');
    const issued = await this.issueOtp({
      organizationId,
      userId,
      email: challenge.user.email,
      firstName: challenge.user.employee?.firstName ?? 'there',
      organizationName: challenge.user.organization.name,
      purpose: 'EMAIL_VERIFICATION',
      enforceCooldown: true,
      resent: true,
    });
    return {
      challengeToken: issued.challengeToken,
      expiresAt: issued.expiresAt,
      resendAvailableAt: issued.resendAvailableAt,
      message: 'A new email verification code has been queued.',
    };
  }

  async verifyEmail(userId: string, organizationId: string, input: VerifyEmailOtpDto) {
    const current = await this.prisma.user.findFirst({ where: { id: userId, organizationId } });
    if (!current) throw new UnauthorizedException('Authenticated account is unavailable');
    const challenge = await this.validateOtp(input, 'EMAIL_VERIFICATION', { userId, organizationId });
    const emailVerifiedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await this.consumeOtp(tx, challenge);
      await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'OTP_VERIFICATION_SUCCEEDED',
          resourceType: 'OtpChallenge',
          resourceId: challenge.id,
          metadata: { purpose: 'EMAIL_VERIFICATION' },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: userId,
          action: 'EMAIL_VERIFIED',
          resourceType: 'User',
          resourceId: userId,
        },
      });
    });
    return { alreadyVerified: false, emailVerifiedAt, message: 'Email verified.' };
  }

  async requestPasswordResetOtp(input: ForgotPasswordDto) {
    const challengeToken = this.createDecoyToken();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const resendAvailableAt = new Date(Date.now() + OTP_RESEND_COOLDOWN_MS);
    const generic = {
      message: 'If that account exists, a password reset code has been queued.',
      challengeToken,
      expiresAt,
      resendAvailableAt,
    };
    const organization = await this.prisma.organization.findUnique({
      where: { slug: input.organizationSlug.trim().toLowerCase() },
    });
    if (!organization || organization.status !== 'ACTIVE') return generic;
    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: organization.id, email: input.email.trim().toLowerCase() } },
      include: { employee: true },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !user.passwordHash ||
      !user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(user.employee.status)
    )
      return generic;
    try {
      const issued = await this.issueOtp({
        organizationId: organization.id,
        userId: user.id,
        email: user.email,
        firstName: user.employee?.firstName ?? 'there',
        organizationName: organization.name,
        purpose: 'PASSWORD_RESET',
        enforceCooldown: true,
      });
      return {
        ...generic,
        challengeToken: issued.challengeToken,
        expiresAt: issued.expiresAt,
        resendAvailableAt: issued.resendAvailableAt,
      };
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) return generic;
      throw error;
    }
  }

  async resendPasswordResetOtp(input: ResendOtpDto) {
    const decoy = this.resendDecoy(input.challengeToken);
    if (decoy) return decoy;
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { challengeTokenHash: this.digest(input.challengeToken) },
      include: { user: { include: { employee: true, organization: true } } },
    });
    if (
      !challenge ||
      challenge.purpose !== 'PASSWORD_RESET' ||
      challenge.usedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.user.status !== 'ACTIVE' ||
      challenge.user.organization.status !== 'ACTIVE' ||
      !challenge.user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(challenge.user.employee.status)
    )
      throw new UnauthorizedException('Password reset challenge is invalid or expired');
    const issued = await this.issueOtp({
      organizationId: challenge.organizationId,
      userId: challenge.userId,
      email: challenge.user.email,
      firstName: challenge.user.employee?.firstName ?? 'there',
      organizationName: challenge.user.organization.name,
      purpose: 'PASSWORD_RESET',
      enforceCooldown: true,
      resent: true,
    });
    return {
      challengeToken: issued.challengeToken,
      expiresAt: issued.expiresAt,
      resendAvailableAt: issued.resendAvailableAt,
      message: 'A new password reset code has been queued.',
    };
  }

  async verifyPasswordResetOtp(input: VerifyPasswordResetOtpDto) {
    const challenge = await this.validateOtp(input, 'PASSWORD_RESET');
    const resetToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 15 * 60_000);
    await this.prisma.$transaction(async (tx) => {
      await this.consumeOtp(tx, challenge);
      await tx.passwordResetToken.updateMany({
        where: { userId: challenge.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      const authorization = await tx.passwordResetToken.create({
        data: {
          organizationId: challenge.organizationId,
          userId: challenge.userId,
          tokenHash: this.digest(resetToken),
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: challenge.organizationId,
          actorUserId: challenge.userId,
          action: 'OTP_VERIFICATION_SUCCEEDED',
          resourceType: 'OtpChallenge',
          resourceId: challenge.id,
          metadata: { purpose: 'PASSWORD_RESET' },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: challenge.organizationId,
          actorUserId: challenge.userId,
          action: 'PASSWORD_RESET_OTP_VERIFIED',
          resourceType: 'PasswordResetToken',
          resourceId: authorization.id,
        },
      });
    });
    return { resetToken, expiresAt };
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
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !user.passwordHash ||
      !user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(user.employee.status)
    )
      return generic;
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
    return { ...generic, resetUrl: isProductionLike() ? undefined : resetUrl };
  }

  async resetPassword(input: ResetPasswordDto) {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.digest(input.token) },
      include: { user: { include: { employee: true, organization: true } } },
    });
    if (
      !record ||
      record.usedAt ||
      record.expiresAt <= new Date() ||
      record.user.status !== 'ACTIVE' ||
      record.user.organization.status !== 'ACTIVE' ||
      !record.user.employee ||
      !['ACTIVE', 'LEAVE_OF_ABSENCE'].includes(record.user.employee.status)
    )
      throw new BadRequestException('Password reset link is invalid or expired');
    const passwordHash = await hash(input.password);
    await this.prisma.$transaction(async (tx) => {
      const usedAt = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt },
      });
      if (claimed.count !== 1) throw new BadRequestException('Password reset link is invalid or expired');
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.passwordResetToken.updateMany({ where: { userId: record.userId, usedAt: null }, data: { usedAt } });
      await tx.otpChallenge.updateMany({ where: { userId: record.userId, usedAt: null }, data: { usedAt } });
      await tx.session.deleteMany({ where: { userId: record.userId } });
      await tx.auditLog.create({
        data: {
          organizationId: record.organizationId,
          actorUserId: record.userId,
          action: 'PASSWORD_RESET_COMPLETED',
          resourceType: 'User',
          resourceId: record.userId,
        },
      });
    });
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
      this.prisma.otpChallenge.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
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
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { mfaEnabled: true, emailVerifiedAt: true },
    });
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
      this.prisma.otpChallenge.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.emailOutbox.create({
        data: {
          organizationId,
          recipient: user.email,
          template: 'SECURITY_NOTICE',
          subject: `CitiSphere two-step verification ${input.enabled ? 'enabled' : 'disabled'}`,
          payload: {
            firstName: user.employee?.firstName ?? 'there',
            organizationName: user.organization.name,
            action: `Two-step verification was ${input.enabled ? 'enabled' : 'disabled'} for your account.`,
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
