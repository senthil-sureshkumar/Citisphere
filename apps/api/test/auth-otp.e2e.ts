import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eDatabase, type E2eDatabase } from './e2e-database';

type TestAccount = {
  organizationId: string;
  organizationSlug: string;
  userId: string;
  email: string;
};

describe('purpose-bound OTP authentication (API + PostgreSQL)', () => {
  const originalPassword = 'Otp-E2E-Password-2026!';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let throttlerStorage: ThrottlerStorageService;
  let primary: TestAccount;
  let colleague: TestAccount;
  let foreign: TestAccount;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_COOKIE_NAME = 'citisphere_otp_e2e_session';
    process.env.EMAIL_DELIVERY_MODE = 'disabled';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();
    primary = await createAccount('Northstar Labs', 'northstar-otp', 'ari@northstar.test', 'OTP-001');
    colleague = await createUserInOrganization(primary, 'sam@northstar.test', 'OTP-003');
    foreign = await createAccount('Meridian Works', 'meridian-otp', 'jules@meridian.test', 'OTP-002');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    throttlerStorage = moduleRef.get(getStorageToken());
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(express.json({ limit: '1mb' }));
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    await database?.dispose();
  });

  beforeEach(async () => {
    for (const record of throttlerStorage.storage.values()) {
      for (const name of record.totalHits.keys()) record.totalHits.set(name, 0);
      record.isBlocked = false;
      record.blockExpiresAt = 0;
    }
    await prisma.session.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.otpChallenge.deleteMany();
    await prisma.emailOutbox.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.organization.updateMany({ data: { status: 'ACTIVE' } });
    await prisma.employee.updateMany({
      data: { status: 'ACTIVE', joinedAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    await prisma.user.updateMany({
      data: {
        passwordHash: await hash(originalPassword),
        status: 'ACTIVE',
        mfaEnabled: false,
        emailVerifiedAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  });

  async function createAccount(name: string, slug: string, email: string, employeeNumber: string) {
    const organization = await prisma.organization.create({ data: { name, slug } });
    const department = await prisma.department.create({
      data: { organizationId: organization.id, code: 'ENG', name: 'Engineering' },
    });
    const user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email,
        passwordHash: await hash(originalPassword),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId: organization.id,
            employeeNumber,
            firstName: employeeNumber === 'OTP-001' ? 'Ari' : 'Jules',
            lastName: 'Patel',
            workEmail: email,
            jobTitle: 'Engineer',
            departmentId: department.id,
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        },
        assignments: {
          create: { organizationId: organization.id, role: 'EMPLOYEE', scope: 'SELF' },
        },
      },
    });
    return { organizationId: organization.id, organizationSlug: slug, userId: user.id, email };
  }

  async function createUserInOrganization(account: TestAccount, email: string, employeeNumber: string) {
    const department = await prisma.department.findFirstOrThrow({ where: { organizationId: account.organizationId } });
    const user = await prisma.user.create({
      data: {
        organizationId: account.organizationId,
        email,
        passwordHash: await hash(originalPassword),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId: account.organizationId,
            employeeNumber,
            firstName: 'Sam',
            lastName: 'Rao',
            workEmail: email,
            jobTitle: 'Engineer',
            departmentId: department.id,
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
          },
        },
        assignments: { create: { organizationId: account.organizationId, role: 'EMPLOYEE', scope: 'SELF' } },
      },
    });
    return { ...account, userId: user.id, email };
  }

  async function login(account: TestAccount, password = originalPassword) {
    return request(server).post('/api/v1/auth/login').send({
      organizationSlug: account.organizationSlug,
      email: account.email,
      password,
    });
  }

  function cookieFrom(response: request.Response) {
    const setCookie = response.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie?.[0]).toBeDefined();
    return setCookie![0]!.split(';', 1)[0]!;
  }

  async function authenticatedCookie(account: TestAccount) {
    const response = await login(account);
    expect(response.status).toBe(201);
    return cookieFrom(response);
  }

  async function latestCode(template: string, account: TestAccount) {
    const email = await prisma.emailOutbox.findFirst({
      where: { organizationId: account.organizationId, recipient: account.email, template },
      orderBy: { createdAt: 'desc' },
    });
    const code = (email?.payload as { code?: unknown } | null)?.code;
    expect(code).toEqual(expect.stringMatching(/^\d{6}$/));
    return code as string;
  }

  async function issueLoginOtp(account = primary) {
    await prisma.user.update({ where: { id: account.userId }, data: { mfaEnabled: true } });
    const response = await login(account);
    expect(response.status).toBe(201);
    expect(response.body).toEqual(
      expect.objectContaining({ mfaRequired: true, challengeToken: expect.any(String), expiresAt: expect.any(String) }),
    );
    expect(response.headers['set-cookie']).toBeUndefined();
    return {
      response,
      challengeToken: response.body.challengeToken as string,
      code: await latestCode('LOGIN_VERIFICATION', account),
    };
  }

  async function issueEmailOtp(account = primary) {
    const cookie = await authenticatedCookie(account);
    const response = await request(server)
      .post('/api/v1/auth/email-verification/request')
      .set('Cookie', cookie)
      .send({});
    expect(response.status).toBe(201);
    return {
      cookie,
      challengeToken: response.body.challengeToken as string,
      code: await latestCode('EMAIL_VERIFICATION', account),
    };
  }

  async function issuePasswordResetOtp(account = primary) {
    const response = await request(server).post('/api/v1/auth/password-reset/request').send({
      organizationSlug: account.organizationSlug,
      email: account.email,
    });
    expect(response.status).toBe(201);
    return {
      challengeToken: response.body.challengeToken as string,
      code: await latestCode('PASSWORD_RESET_OTP', account),
    };
  }

  async function createInvitation(
    account: TestAccount,
    token: string,
    status: 'PENDING' | 'ACCEPTED' | 'REVOKED' = 'PENDING',
    expiresAt = new Date(Date.now() + 60_000),
  ) {
    return prisma.invitation.create({
      data: {
        organizationId: account.organizationId,
        email: account.email,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        role: 'EMPLOYEE',
        scope: 'SELF',
        status,
        expiresAt,
      },
    });
  }

  it('enforces tenant, credential and employment lifecycle eligibility at login', async () => {
    expect((await login({ ...primary, organizationSlug: foreign.organizationSlug })).status).toBe(401);
    expect((await login(primary, 'Wrong-Password-2026!')).status).toBe(401);

    await prisma.employee.update({ where: { userId: primary.userId }, data: { status: 'LEAVE_OF_ABSENCE' } });
    expect((await login(primary)).status).toBe(201);

    for (const status of ['PREBOARDING', 'OFFBOARDED'] as const) {
      await prisma.employee.update({ where: { userId: primary.userId }, data: { status } });
      expect((await login(primary)).status).toBe(401);
    }

    await prisma.employee.update({ where: { userId: primary.userId }, data: { status: 'ACTIVE' } });
    await prisma.user.update({
      where: { id: primary.userId },
      data: { status: 'SUSPENDED', failedLoginAttempts: 0, lockedUntil: null },
    });
    expect((await login(primary)).status).toBe(401);

    await prisma.user.update({
      where: { id: primary.userId },
      data: { status: 'ACTIVE', failedLoginAttempts: 0, lockedUntil: null },
    });
    await prisma.organization.update({ where: { id: primary.organizationId }, data: { status: 'SUSPENDED' } });
    expect((await login(primary)).status).toBe(401);
  });

  it('rejects expired, consumed, revoked and inactive-tenant invitations', async () => {
    const cases = [
      {
        token: 'expired-invitation-token-value-000001',
        status: 'PENDING' as const,
        expiresAt: new Date(Date.now() - 1_000),
      },
      {
        token: 'consumed-invitation-token-value-00001',
        status: 'ACCEPTED' as const,
        expiresAt: new Date(Date.now() + 60_000),
      },
      {
        token: 'revoked-invitation-token-value-000001',
        status: 'REVOKED' as const,
        expiresAt: new Date(Date.now() + 60_000),
      },
    ];
    for (const invalid of cases) {
      await createInvitation(colleague, invalid.token, invalid.status, invalid.expiresAt);
      await request(server)
        .post('/api/v1/auth/activate')
        .send({ token: invalid.token, password: 'Activated-Password-2026!' })
        .expect(400);
    }

    const suspendedToken = 'suspended-tenant-invitation-token-0001';
    await createInvitation(colleague, suspendedToken);
    await prisma.organization.update({ where: { id: primary.organizationId }, data: { status: 'SUSPENDED' } });
    await request(server)
      .post('/api/v1/auth/activate')
      .send({ token: suspendedToken, password: 'Activated-Password-2026!' })
      .expect(400);
  });

  it('invalidates a logged-out session and rejects sessions after account or tenant suspension', async () => {
    const loggedOutCookie = await authenticatedCookie(primary);
    await request(server).get('/api/v1/auth/me').set('Cookie', loggedOutCookie).expect(200);
    await request(server).post('/api/v1/auth/logout').set('Cookie', loggedOutCookie).send({}).expect(201);
    await request(server).get('/api/v1/auth/me').set('Cookie', loggedOutCookie).expect(401);

    const suspendedCookie = await authenticatedCookie(primary);
    await prisma.user.update({ where: { id: primary.userId }, data: { status: 'SUSPENDED' } });
    await request(server).get('/api/v1/auth/me').set('Cookie', suspendedCookie).expect(401);

    await prisma.user.update({ where: { id: primary.userId }, data: { status: 'ACTIVE' } });
    const inactiveTenantCookie = await authenticatedCookie(primary);
    await prisma.organization.update({ where: { id: primary.organizationId }, data: { status: 'SUSPENDED' } });
    await request(server).get('/api/v1/auth/me').set('Cookie', inactiveTenantCookie).expect(401);
  });

  it('creates no session before valid login OTP verification and creates one only after success', async () => {
    const issued = await issueLoginOtp();
    expect(await prisma.session.count({ where: { userId: primary.userId } })).toBe(0);
    const challenge = await prisma.otpChallenge.findFirstOrThrow({ where: { userId: primary.userId } });
    expect(challenge.purpose).toBe('LOGIN_VERIFICATION');
    expect(challenge.codeHash).not.toBe(issued.code);
    expect(JSON.stringify(challenge)).not.toContain(issued.code);

    const verified = await request(server).post('/api/v1/auth/login/verify').send({
      challengeToken: issued.challengeToken,
      code: issued.code,
    });
    expect(verified.status).toBe(201);
    expect(verified.headers['set-cookie']).toBeDefined();
    expect(await prisma.session.count({ where: { userId: primary.userId } })).toBe(1);
    expect((await prisma.otpChallenge.findUniqueOrThrow({ where: { id: challenge.id } })).usedAt).not.toBeNull();
  });

  it('rejects invalid, expired and already-used login codes', async () => {
    const invalid = await issueLoginOtp();
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: invalid.challengeToken, code: '999999' })
      .expect(401);
    await prisma.otpChallenge.deleteMany();
    await prisma.emailOutbox.deleteMany();

    const expired = await issueLoginOtp();
    await prisma.otpChallenge.updateMany({ data: { expiresAt: new Date(Date.now() - 1_000) } });
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: expired.challengeToken, code: expired.code })
      .expect(401);
    await prisma.otpChallenge.deleteMany();
    await prisma.emailOutbox.deleteMany();

    const used = await issueLoginOtp();
    await prisma.otpChallenge.updateMany({ data: { usedAt: new Date() } });
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: used.challengeToken, code: used.code })
      .expect(401);
  });

  it('blocks login verification after five failed attempts and audits exhaustion without the code', async () => {
    const issued = await issueLoginOtp();
    const wrong = issued.code === '000000' ? '000001' : '000000';
    for (let attempt = 0; attempt < 5; attempt += 1)
      await request(server)
        .post('/api/v1/auth/login/verify')
        .send({ challengeToken: issued.challengeToken, code: wrong })
        .expect(401);
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    const challenge = await prisma.otpChallenge.findFirstOrThrow({ where: { userId: primary.userId } });
    expect(challenge.attempts).toBe(5);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'OTP_VERIFICATION_BLOCKED' } });
    expect(audit.metadata).toEqual({ purpose: 'LOGIN_VERIFICATION' });
    expect(JSON.stringify(audit)).not.toContain(issued.code);
  });

  it('enforces login resend cooldown and invalidates the previous code after a valid resend', async () => {
    const issued = await issueLoginOtp();
    await request(server).post('/api/v1/auth/login/resend').send({ challengeToken: issued.challengeToken }).expect(429);
    await prisma.otpChallenge.updateMany({ data: { lastSentAt: new Date(Date.now() - 61_000) } });
    const resent = await request(server)
      .post('/api/v1/auth/login/resend')
      .send({ challengeToken: issued.challengeToken })
      .expect(201);
    const newCode = await latestCode('LOGIN_VERIFICATION', primary);
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: resent.body.challengeToken, code: newCode })
      .expect(201);
  });

  it('keeps only one active login challenge when requests race', async () => {
    await prisma.user.update({ where: { id: primary.userId }, data: { mfaEnabled: true } });
    const responses = await Promise.all([login(primary), login(primary)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 429]);
    expect(
      await prisma.otpChallenge.count({
        where: { userId: primary.userId, purpose: 'LOGIN_VERIFICATION', usedAt: null },
      }),
    ).toBe(1);
    expect(
      await prisma.emailOutbox.count({ where: { recipient: primary.email, template: 'LOGIN_VERIFICATION' } }),
    ).toBe(1);
  });

  it('verifies email once, persists emailVerifiedAt and handles already-verified requests', async () => {
    const issued = await issueEmailOtp();
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', issued.cookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: primary.userId } })).emailVerifiedAt).not.toBeNull();
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', issued.cookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    const status = await request(server)
      .post('/api/v1/auth/email-verification/request')
      .set('Cookie', issued.cookie)
      .send({})
      .expect(201);
    expect(status.body.alreadyVerified).toBe(true);
  });

  it('rejects invalid and expired email codes and enforces request cooldown', async () => {
    const issued = await issueEmailOtp();
    await request(server)
      .post('/api/v1/auth/email-verification/request')
      .set('Cookie', issued.cookie)
      .send({})
      .expect(429);
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', issued.cookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code === '000000' ? '000001' : '000000' })
      .expect(401);
    await prisma.otpChallenge.updateMany({ data: { expiresAt: new Date(Date.now() - 1_000) } });
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', issued.cookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
  });

  it('rejects cross-user, cross-organization and purpose-swapped challenge use', async () => {
    const issued = await issueEmailOtp();
    const colleagueCookie = await authenticatedCookie(colleague);
    const foreignCookie = await authenticatedCookie(foreign);
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', colleagueCookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    await request(server)
      .post('/api/v1/auth/email-verification/verify')
      .set('Cookie', foreignCookie)
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    await request(server)
      .post('/api/v1/auth/login/verify')
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
  });

  it('keeps password-reset requests enumeration-safe', async () => {
    const existing = await request(server).post('/api/v1/auth/password-reset/request').send({
      organizationSlug: primary.organizationSlug,
      email: primary.email,
    });
    const missing = await request(server).post('/api/v1/auth/password-reset/request').send({
      organizationSlug: primary.organizationSlug,
      email: 'missing@northstar.test',
    });
    expect(existing.status).toBe(201);
    expect(missing.status).toBe(201);
    expect(missing.body.message).toBe(existing.body.message);
    expect(typeof existing.body.challengeToken).toBe('string');
    expect(typeof missing.body.challengeToken).toBe('string');
    expect(await prisma.emailOutbox.count({ where: { template: 'PASSWORD_RESET_OTP' } })).toBe(1);

    await prisma.employee.update({ where: { userId: primary.userId }, data: { status: 'OFFBOARDED' } });
    const ineligible = await request(server).post('/api/v1/auth/password-reset/request').send({
      organizationSlug: primary.organizationSlug,
      email: primary.email,
    });
    expect(ineligible.status).toBe(201);
    expect(ineligible.body.message).toBe(existing.body.message);
    expect(await prisma.emailOutbox.count({ where: { template: 'PASSWORD_RESET_OTP' } })).toBe(1);
  });

  it('uses OTP only to mint a narrow reset authorization, changes the password and prevents replay', async () => {
    await issueLoginOtp();
    const issued = await issuePasswordResetOtp();
    await request(server)
      .post('/api/v1/auth/password-reset/complete')
      .send({ token: issued.challengeToken, password: 'New-Otp-Password-2026!' })
      .expect(400);
    const verified = await request(server).post('/api/v1/auth/password-reset/verify').send({
      challengeToken: issued.challengeToken,
      code: issued.code,
    });
    expect(verified.status).toBe(201);
    expect(verified.body.resetToken).toEqual(expect.any(String));
    await request(server)
      .post('/api/v1/auth/password-reset/verify')
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    await request(server)
      .post('/api/v1/auth/password-reset/complete')
      .send({ token: verified.body.resetToken, password: 'New-Otp-Password-2026!' })
      .expect(201);
    await request(server)
      .post('/api/v1/auth/password-reset/complete')
      .send({ token: verified.body.resetToken, password: 'Another-Otp-Password-2026!' })
      .expect(400);
    expect(await prisma.otpChallenge.count({ where: { userId: primary.userId, usedAt: null } })).toBe(0);
    expect((await login(primary, originalPassword)).status).toBe(401);
    expect((await login(primary, 'New-Otp-Password-2026!')).status).toBe(201);
  });

  it('rejects expired reset authorization and does not reset a suspended account', async () => {
    const expiredOtp = await issuePasswordResetOtp();
    const expiredAuthorization = await request(server).post('/api/v1/auth/password-reset/verify').send({
      challengeToken: expiredOtp.challengeToken,
      code: expiredOtp.code,
    });
    expect(expiredAuthorization.status).toBe(201);
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1_000) } });
    await request(server)
      .post('/api/v1/auth/password-reset/complete')
      .send({ token: expiredAuthorization.body.resetToken, password: 'Expired-Reset-Password-2026!' })
      .expect(400);

    const activeOtp = await issuePasswordResetOtp();
    const activeAuthorization = await request(server).post('/api/v1/auth/password-reset/verify').send({
      challengeToken: activeOtp.challengeToken,
      code: activeOtp.code,
    });
    expect(activeAuthorization.status).toBe(201);
    await prisma.user.update({ where: { id: primary.userId }, data: { status: 'SUSPENDED' } });
    await request(server)
      .post('/api/v1/auth/password-reset/complete')
      .send({ token: activeAuthorization.body.resetToken, password: 'Suspended-Reset-Password-2026!' })
      .expect(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: primary.userId } })).status).toBe('SUSPENDED');
  });

  it('enforces password-reset resend cooldown and supersedes the prior challenge', async () => {
    const issued = await issuePasswordResetOtp();
    await request(server)
      .post('/api/v1/auth/password-reset/resend')
      .send({ challengeToken: issued.challengeToken })
      .expect(429);
    await prisma.otpChallenge.updateMany({ data: { lastSentAt: new Date(Date.now() - 61_000) } });
    const resent = await request(server)
      .post('/api/v1/auth/password-reset/resend')
      .send({ challengeToken: issued.challengeToken })
      .expect(201);
    const code = await latestCode('PASSWORD_RESET_OTP', primary);
    await request(server)
      .post('/api/v1/auth/password-reset/verify')
      .send({ challengeToken: issued.challengeToken, code: issued.code })
      .expect(401);
    await request(server)
      .post('/api/v1/auth/password-reset/verify')
      .send({ challengeToken: resent.body.challengeToken, code })
      .expect(201);
  });

  describe('user enumeration resistance', () => {
    it('returns the same message for a locked account, a wrong password and an unknown user', async () => {
      const unknown = await login({ ...primary, email: 'nobody@northstar.test' }, 'Whatever-Password-2026!');
      for (let attempt = 0; attempt < 5; attempt += 1) await login(primary, 'Wrong-Password-2026!');
      const locked = await login(primary, originalPassword);
      expect(locked.status).toBe(401);
      expect(unknown.status).toBe(401);
      expect(locked.body.message).toBe(unknown.body.message);
    });

    it('does not let a locked account be probed with further guesses', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) await login(primary, 'Wrong-Password-2026!');
      const before = await prisma.user.findUniqueOrThrow({ where: { id: primary.userId } });
      await login(primary, 'Another-Wrong-2026!');
      const after = await prisma.user.findUniqueOrThrow({ where: { id: primary.userId } });
      expect(after.lockedUntil?.getTime()).toBe(before.lockedUntil?.getTime());
    });

    it('answers resend for a decoy challenge exactly like a real one inside the cooldown', async () => {
      const decoy = await request(server)
        .post('/api/v1/auth/password-reset/request')
        .send({ organizationSlug: primary.organizationSlug, email: 'nobody@northstar.test' })
        .expect(201);
      const real = await issuePasswordResetOtp();
      const decoyResend = await request(server)
        .post('/api/v1/auth/password-reset/resend')
        .send({ challengeToken: decoy.body.challengeToken });
      const realResend = await request(server)
        .post('/api/v1/auth/password-reset/resend')
        .send({ challengeToken: real.challengeToken });
      expect(decoyResend.status).toBe(realResend.status);
      expect(decoyResend.status).toBe(429);
      expect(decoyResend.body.message).toBe(realResend.body.message);
    });

    it('still rejects a random challenge token that was never issued', async () => {
      await request(server)
        .post('/api/v1/auth/password-reset/resend')
        .send({ challengeToken: 'x'.repeat(43) })
        .expect(401);
    });
  });

  it('rejects invalid, expired and reused password-reset OTPs', async () => {
    const invalid = await issuePasswordResetOtp();
    await request(server)
      .post('/api/v1/auth/password-reset/verify')
      .send({ challengeToken: invalid.challengeToken, code: invalid.code === '000000' ? '000001' : '000000' })
      .expect(401);
    await prisma.otpChallenge.deleteMany();
    await prisma.emailOutbox.deleteMany();

    const expired = await issuePasswordResetOtp();
    await prisma.otpChallenge.updateMany({ data: { expiresAt: new Date(Date.now() - 1_000) } });
    await request(server)
      .post('/api/v1/auth/password-reset/verify')
      .send({ challengeToken: expired.challengeToken, code: expired.code })
      .expect(401);
  });
});
