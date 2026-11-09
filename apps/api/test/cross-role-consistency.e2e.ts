import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eDatabase, type E2eDatabase } from './e2e-database';

type Status = 'ACTIVE' | 'LEAVE_OF_ABSENCE' | 'PREBOARDING' | 'OFFBOARDED';
type Roles = { role: 'HR' | 'EXECUTIVE'; scope: 'ORGANIZATION' }[];

/**
 * One database, three logins. Within a company the Employee, HR and Executive logins are different views of the same
 * records, so the same fact must read the same wherever it appears. Companies never see each other's numbers.
 */
describe('cross-role consistency inside one company (API + PostgreSQL)', () => {
  const password = 'Consistency-E2E-Password-2026!';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_COOKIE_NAME = 'citisphere_consistency_session';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = 'e2e-only-engagement-secret-at-least-32-characters';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();

    // Company Alpha: 6 people in the active workforce, 1 future starter and 1 leaver (8 stored employee records).
    const alpha = await company('alpha-co', 'Alpha Co', [
      ['hr@alpha.test', 'ACTIVE', [{ role: 'HR', scope: 'ORGANIZATION' }]],
      ['ceo@alpha.test', 'ACTIVE', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION' }]],
      ['employee@alpha.test', 'ACTIVE', []],
      ['two@alpha.test', 'ACTIVE', []],
      ['three@alpha.test', 'ACTIVE', []],
      ['leave@alpha.test', 'LEAVE_OF_ABSENCE', []],
      ['future@alpha.test', 'PREBOARDING', []],
      ['gone@alpha.test', 'OFFBOARDED', []],
    ]);
    await prisma.jobOpening.create({
      data: {
        organizationId: alpha,
        departmentId: await departmentOf(alpha),
        title: 'Open role',
        description: 'Consistency fixture',
        location: 'Remote',
        employmentType: 'Full-time',
        headcount: 2,
        status: 'OPEN',
        createdByUserId: (
          await prisma.user.findFirstOrThrow({ where: { organizationId: alpha, email: 'hr@alpha.test' } })
        ).id,
      },
    });
    // Company Beta is a different tenant with a different shape.
    await company('beta-co', 'Beta Co', [
      ['hr@beta.test', 'ACTIVE', [{ role: 'HR', scope: 'ORGANIZATION' }]],
      ['employee@beta.test', 'ACTIVE', []],
    ]);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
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

  async function departmentOf(organizationId: string) {
    return (await prisma.department.findFirstOrThrow({ where: { organizationId } })).id;
  }

  async function company(slug: string, name: string, people: [string, Status, Roles][]) {
    const organization = await prisma.organization.create({ data: { name, slug } });
    const organizationId = organization.id;
    const department = await prisma.department.create({ data: { organizationId, code: 'ENG', name: 'Engineering' } });
    for (const [email, status, roles] of people) {
      const joinedAt = new Date(status === 'PREBOARDING' ? Date.now() + 90 * 86_400_000 : '2025-01-01T00:00:00.000Z');
      const user = await prisma.user.create({
        data: {
          organizationId,
          email,
          passwordHash: await hash(password),
          status: status === 'OFFBOARDED' ? 'SUSPENDED' : 'ACTIVE',
          employee: {
            create: {
              organizationId,
              employeeNumber: email,
              firstName: 'Test',
              lastName: email,
              workEmail: email,
              jobTitle: 'Tester',
              departmentId: department.id,
              joinedAt,
              status,
            },
          },
          assignments: {
            create: [
              { organizationId, role: 'EMPLOYEE', scope: 'SELF' },
              ...roles.map((entry) => ({ organizationId, ...entry })),
            ],
          },
        },
        include: { employee: true },
      });
      const employeeId = user.employee!.id;
      const fact = (
        eventType: 'EMPLOYMENT_START' | 'EMPLOYMENT_END',
        effectiveAt: string,
        factStatus: Status,
        active: boolean,
      ) =>
        prisma.employeeWorkforceFact.create({
          data: {
            organizationId,
            employeeId,
            eventType,
            status: factStatus,
            active,
            departmentId: department.id,
            effectiveAt: new Date(effectiveAt),
            source: 'E2E',
            sourceKey: `e2e:${eventType}:${email}`,
          },
        });
      if (status === 'PREBOARDING') continue; // not yet part of the workforce, so no workforce fact exists
      await fact('EMPLOYMENT_START', '2025-01-01T00:00:00.000Z', status === 'OFFBOARDED' ? 'ACTIVE' : status, true);
      if (status === 'OFFBOARDED') await fact('EMPLOYMENT_END', '2025-06-01T00:00:00.000Z', 'OFFBOARDED', false);
    }
    return organizationId;
  }

  const cookies = new Map<string, string>();
  async function cookieFor(slug: string, email: string) {
    const key = `${slug}:${email}`;
    const cached = cookies.get(key);
    if (cached) return cached;
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: slug, email, password })
      .expect(201);
    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    cookies.set(key, cookie);
    return cookie;
  }

  async function summary(slug: string, email: string) {
    const cookie = await cookieFor(slug, email);
    return (await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200)).body.metrics;
  }

  it('shows HR and the Executive the same workforce numbers', async () => {
    const [hr, executive] = [await summary('alpha-co', 'hr@alpha.test'), await summary('alpha-co', 'ceo@alpha.test')];
    expect(executive.headcount).toBe(hr.headcount);
    expect(executive.active).toBe(hr.active);
    expect(executive.openRoles).toBe(hr.openRoles);
    expect(hr.openRoles).toBe(1);
  });

  it('counts the active workforce the same way in the summary and in workforce history', async () => {
    const metrics = await summary('alpha-co', 'hr@alpha.test');
    // 6 working people: 5 active plus 1 on leave. The future starter and the leaver are not part of it.
    expect(metrics.active).toBe(6);
    // Stored employee records include the future starter and the leaver, which is a different (and larger) number.
    expect(metrics.headcount).toBe(8);

    for (const email of ['hr@alpha.test', 'ceo@alpha.test']) {
      const cookie = await cookieFor('alpha-co', email);
      const history = (
        await request(server)
          .get(`/api/v1/insights/history/headcount?from=${monthAgo}&to=${today}`)
          .set('Cookie', cookie)
          .expect(200)
      ).body;
      expect(history.range.complete).toBe(true);
      expect(history.points.at(-1).headcount).toBe(metrics.active);
    }
  });

  it('keeps organization-wide analytics away from the Employee login', async () => {
    const cookie = await cookieFor('alpha-co', 'employee@alpha.test');
    await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(403);
    await request(server)
      .get(`/api/v1/insights/history/headcount?from=${monthAgo}&to=${today}`)
      .set('Cookie', cookie)
      .expect(403);
  });

  it('never lets one company see the other company numbers', async () => {
    const alpha = await summary('alpha-co', 'hr@alpha.test');
    const beta = await summary('beta-co', 'hr@beta.test');
    expect(beta.active).toBe(2);
    expect(beta.headcount).toBe(2);
    expect(beta.openRoles).toBe(0);
    expect(alpha.active).not.toBe(beta.active);
    // A user from one company cannot sign in to the other.
    await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: 'beta-co', email: 'hr@alpha.test', password })
      .expect(401);
  });
});
