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

type TrendPoint = { pulseId: string; date: string; responseCount: number; averageScore: number };

/**
 * A pulse's minimum-response threshold only protects respondents if a viewer cannot obtain two aggregates that
 * differ by one person. Five scores of 4 followed by a sixth score of 1: without protection, a range ending before
 * the sixth response gives n=5, avg 4.00, and a later one gives n=6, avg 3.50, which reveals that person's score.
 */
describe('engagement anonymity in workforce trends (API + PostgreSQL)', () => {
  const password = 'Anonymity-E2E-Password-2026!';
  const slug = 'anonymity-org';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let organizationId: string;
  let departmentAId: string;
  let departmentBId: string;
  let closedPulseId: string;
  let sequence = 0;
  const cookies = new Map<string, string>();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_COOKIE_NAME = 'citisphere_e2e_session';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = 'e2e-only-engagement-secret-at-least-32-characters';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();

    const organization = await prisma.organization.create({ data: { name: 'Anonymity Org', slug } });
    organizationId = organization.id;
    const [departmentA, departmentB] = await Promise.all([
      prisma.department.create({ data: { organizationId, code: 'A', name: 'Department A' } }),
      prisma.department.create({ data: { organizationId, code: 'B', name: 'Department B' } }),
    ]);
    departmentAId = departmentA.id;
    departmentBId = departmentB.id;

    await principal('hr@anon.test', departmentBId, { role: 'HR', scope: 'ORGANIZATION' });
    await principal('ceo@anon.test', departmentBId, { role: 'EXECUTIVE', scope: 'ORGANIZATION' });
    await principal('hod-a@anon.test', departmentAId, {
      role: 'EXECUTIVE',
      scope: 'DEPARTMENT',
      departmentId: departmentAId,
    });
    await principal('hod-b@anon.test', departmentBId, {
      role: 'EXECUTIVE',
      scope: 'DEPARTMENT',
      departmentId: departmentBId,
    });

    closedPulseId = (
      await pulseFixture({
        status: 'CLOSED',
        opensAt: '2026-09-01T00:00:00.000Z',
        closesAt: '2026-09-30T12:00:00.000Z',
        minimumResponses: 5,
        responses: [
          ...Array.from({ length: 5 }, () => ({
            departmentId: departmentAId,
            score: 4,
            createdAt: '2026-09-10T12:00:00.000Z',
          })),
          { departmentId: departmentAId, score: 1, createdAt: '2026-09-20T12:00:00.000Z' },
          { departmentId: departmentBId, score: 2, createdAt: '2026-09-21T12:00:00.000Z' },
          { departmentId: departmentBId, score: 2, createdAt: '2026-09-22T12:00:00.000Z' },
        ],
      })
    ).id;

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

  async function principal(
    email: string,
    departmentId: string,
    assignment: { role: 'HR' | 'EXECUTIVE'; scope: 'ORGANIZATION' | 'DEPARTMENT'; departmentId?: string },
  ) {
    await prisma.user.create({
      data: {
        organizationId,
        email,
        passwordHash: await hash(password),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId,
            employeeNumber: email,
            firstName: 'Test',
            lastName: email,
            workEmail: email,
            jobTitle: 'Tester',
            departmentId,
            joinedAt: new Date('2025-01-01T00:00:00.000Z'),
          },
        },
        assignments: {
          create: [
            { organizationId, role: 'EMPLOYEE', scope: 'SELF' },
            { organizationId, ...assignment },
          ],
        },
      },
    });
  }

  async function pulseFixture(input: {
    status: 'OPEN' | 'CLOSED';
    opensAt: string;
    closesAt: string;
    minimumResponses: number;
    responses: Array<{ departmentId: string; score: number; createdAt: string }>;
  }) {
    sequence += 1;
    const pulse = await prisma.engagementPulse.create({
      data: {
        organizationId,
        title: `Pulse ${sequence}`,
        question: 'How are you?',
        status: input.status,
        minimumResponses: input.minimumResponses,
        opensAt: new Date(input.opensAt),
        closesAt: new Date(input.closesAt),
        createdByUserId: 'e2e-fixture',
      },
    });
    await prisma.engagementResponse.createMany({
      data: input.responses.map((response, index) => ({
        organizationId,
        pulseId: pulse.id,
        departmentId: response.departmentId,
        respondentHash: `${pulse.id}-${index}`,
        score: response.score,
        createdAt: new Date(response.createdAt),
      })),
    });
    return pulse;
  }

  async function cookieFor(email: string) {
    const cached = cookies.get(email);
    if (cached) return cached;
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: slug, email, password })
      .expect(201);
    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    cookies.set(email, cookie);
    return cookie;
  }

  async function trend(email: string, from: string, to: string, pulseId = closedPulseId) {
    const response = await request(server)
      .get(`/api/v1/insights/workforce?from=${from}&to=${to}`)
      .set('Cookie', await cookieFor(email))
      .expect(200);
    return (response.body.trends.engagement as TrendPoint[]).find((point) => point.pulseId === pulseId);
  }

  async function employeeCookie(email: string) {
    await prisma.user.create({
      data: {
        organizationId,
        email,
        passwordHash: await hash(password),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId,
            employeeNumber: email,
            firstName: 'Respondent',
            lastName: email,
            workEmail: email,
            jobTitle: 'Analyst',
            departmentId: departmentAId,
            joinedAt: new Date('2025-01-01T00:00:00.000Z'),
          },
        },
        assignments: { create: { organizationId, role: 'EMPLOYEE', scope: 'SELF' } },
      },
    });
    return cookieFor(email);
  }

  const openWindow = { opensAt: '2026-09-01T00:00:00.000Z', closesAt: '2099-12-31T00:00:00.000Z' };
  const viewers = ['hr@anon.test', 'ceo@anon.test', 'hod-a@anon.test'];

  async function analytics(email: string, pulseId: string) {
    const response = await request(server)
      .get(`/api/v1/engagement/pulses/${pulseId}/analytics`)
      .set('Cookie', await cookieFor(email))
      .expect(200);
    return response.body as Record<string, unknown>;
  }

  describe('live results on open pulses', () => {
    it.each(viewers)('gives %s only the count and a hidden-until-close state', async (email) => {
      const open = await pulseFixture({
        status: 'OPEN',
        ...openWindow,
        minimumResponses: 3,
        responses: Array.from({ length: 6 }, () => ({
          departmentId: departmentAId,
          score: 5,
          createdAt: '2026-09-10T12:00:00.000Z',
        })),
      });
      await prisma.engagementResponse.updateMany({
        where: { pulseId: open.id },
        data: { comment: 'A private comment' },
      });
      const body = await analytics(email, open.id);
      expect(Object.keys(body).sort()).toEqual(['available', 'message', 'pulseId', 'responseCount', 'state']);
      expect(body).toMatchObject({
        pulseId: open.id,
        responseCount: 6,
        available: false,
        state: 'HIDDEN_UNTIL_CLOSED',
        message: 'Results are hidden until this pulse closes.',
      });
      expect(JSON.stringify(body)).not.toContain('A private comment');
    });

    it('shows nothing changing except the count when responses 5 and 6 arrive', async () => {
      const open = await pulseFixture({
        status: 'OPEN',
        ...openWindow,
        minimumResponses: 3,
        responses: Array.from({ length: 4 }, () => ({
          departmentId: departmentAId,
          score: 4,
          createdAt: '2026-09-10T12:00:00.000Z',
        })),
      });

      // Every surface that could carry engagement results, for a viewer who polls while responses arrive.
      const observe = async (email: string) => {
        const cookie = await cookieFor(email);
        const get = (path: string) => request(server).get(path).set('Cookie', cookie).expect(200);
        const range = 'from=2026-08-01&to=2026-12-31';
        const [detail, pulses, workforce, csv, explainable, dashboard, search] = await Promise.all([
          analytics(email, open.id),
          get('/api/v1/engagement/pulses'),
          get(`/api/v1/insights/workforce?${range}`),
          get(`/api/v1/insights/report.csv?${range}`),
          get('/api/v1/insights/explainable'),
          get('/api/v1/dashboard'),
          get('/api/v1/search?q=Pulse'),
        ]);
        const listed = (pulses.body as Array<{ id: string; updatedAt: string; _count: { responses: number } }>).find(
          (pulse) => pulse.id === open.id,
        )!;
        const { responseCount, ...detailWithoutCount } = detail;
        const { _count, ...listedWithoutCount } = listed;
        return {
          counts: [responseCount, _count.responses],
          unchanged: {
            detail: detailWithoutCount,
            listed: listedWithoutCount,
            trends: workforce.body.trends.engagement,
            trendResponses: workforce.body.metrics.engagementResponsesInRange,
            // Volatile timestamps aside, these must not move when an open pulse receives a response.
            csv: (csv.text ?? '').replace(/^.*generated.*$/gim, ''),
            insights: (explainable.body.insights as Array<{ type: string; status: string }>).map(
              ({ type, status }) => ({ type, status }),
            ),
            dashboard: dashboard.body.responsibility ?? null,
            search: search.body,
          },
        };
      };

      // Accounts first: a new employee would legitimately change headcount in the CSV.
      const respondents = [
        { cookie: await employeeCookie('respondent-5@anon.test'), score: 1, comment: 'Comment from five' },
        { cookie: await employeeCookie('respondent-6@anon.test'), score: 5, comment: 'Comment from six' },
      ];
      const before = await Promise.all(viewers.map(observe));
      for (const { cookie, score, comment } of respondents) {
        await request(server)
          .post(`/api/v1/engagement/pulses/${open.id}/respond`)
          .set('Cookie', cookie)
          .send({ score, comment })
          .expect(201);
      }
      const after = await Promise.all(viewers.map(observe));

      viewers.forEach((_viewer, index) => {
        expect(before[index]!.counts).toEqual([4, 4]);
        expect(after[index]!.counts).toEqual([6, 6]);
        expect(after[index]!.unchanged).toEqual(before[index]!.unchanged);
      });
      expect(JSON.stringify(after)).not.toContain('Comment from');
    });

    it('keeps a draft pulse hidden too', async () => {
      const draft = await prisma.engagementPulse.create({
        data: {
          organizationId,
          title: 'Draft pulse',
          question: 'How are you?',
          status: 'DRAFT',
          minimumResponses: 3,
          opensAt: new Date(openWindow.opensAt),
          closesAt: new Date('2026-09-30T00:00:00.000Z'),
          createdByUserId: 'e2e-fixture',
        },
      });
      expect(await analytics('hr@anon.test', draft.id)).toMatchObject({
        available: false,
        state: 'HIDDEN_UNTIL_CLOSED',
      });
    });

    it('still denies analytics to an employee', async () => {
      await request(server)
        .get(`/api/v1/engagement/pulses/${closedPulseId}/analytics`)
        .set('Cookie', await employeeCookie('no-analytics@anon.test'))
        .expect(403);
    });
  });

  describe('results once a pulse has closed', () => {
    it('returns full results once the threshold is met, scoped to the viewer', async () => {
      expect(await analytics('ceo@anon.test', closedPulseId)).toMatchObject({
        available: true,
        state: 'AVAILABLE',
        responseCount: 8,
        average: 3.13,
        distribution: [
          { score: 1, count: 1 },
          { score: 2, count: 2 },
          { score: 3, count: 0 },
          { score: 4, count: 5 },
          { score: 5, count: 0 },
        ],
      });
      expect(await analytics('hod-a@anon.test', closedPulseId)).toMatchObject({
        available: true,
        responseCount: 6,
        average: 3.5,
      });
    });

    it('keeps results suppressed below the threshold, for the whole pulse and for a small department', async () => {
      const small = await pulseFixture({
        status: 'CLOSED',
        opensAt: '2026-09-01T00:00:00.000Z',
        closesAt: '2026-09-30T12:00:00.000Z',
        minimumResponses: 5,
        responses: Array.from({ length: 4 }, () => ({
          departmentId: departmentAId,
          score: 1,
          createdAt: '2026-09-10T12:00:00.000Z',
        })),
      });
      for (const [email, pulseId, count] of [
        ['hr@anon.test', small.id, 4],
        ['hod-b@anon.test', closedPulseId, 2],
      ] as const) {
        const body = await analytics(email, pulseId);
        expect(body).toMatchObject({ available: false, state: 'BELOW_THRESHOLD', responseCount: count });
        expect(body).not.toHaveProperty('average');
        expect(body).not.toHaveProperty('distribution');
        expect(body).not.toHaveProperty('comments');
      }
    });

    it('unlocks results when HR closes the pulse', async () => {
      const closing = await pulseFixture({
        status: 'OPEN',
        ...openWindow,
        minimumResponses: 3,
        responses: Array.from({ length: 3 }, () => ({
          departmentId: departmentAId,
          score: 2,
          createdAt: '2026-09-10T12:00:00.000Z',
        })),
      });
      expect(await analytics('ceo@anon.test', closing.id)).toMatchObject({ state: 'HIDDEN_UNTIL_CLOSED' });
      await request(server)
        .patch(`/api/v1/engagement/pulses/${closing.id}`)
        .set('Cookie', await cookieFor('hr@anon.test'))
        .send({ status: 'CLOSED' })
        .expect(200);
      expect(await analytics('ceo@anon.test', closing.id)).toMatchObject({ available: true, average: 2 });
    });

    it('treats an open pulse past its close date as closed', async () => {
      const lapsed = await pulseFixture({
        status: 'OPEN',
        opensAt: '2026-08-01T00:00:00.000Z',
        closesAt: '2026-08-31T12:00:00.000Z',
        minimumResponses: 3,
        responses: Array.from({ length: 3 }, () => ({
          departmentId: departmentAId,
          score: 3,
          createdAt: '2026-08-10T12:00:00.000Z',
        })),
      });
      expect(await analytics('hr@anon.test', lapsed.id)).toMatchObject({ available: true, average: 3 });
    });

    it('returns comments in an order unrelated to when they were submitted', async () => {
      const commented = await pulseFixture({
        status: 'CLOSED',
        opensAt: '2026-09-01T00:00:00.000Z',
        closesAt: '2026-09-30T12:00:00.000Z',
        minimumResponses: 5,
        responses: Array.from({ length: 5 }, () => ({
          departmentId: departmentAId,
          score: 3,
          createdAt: '2026-09-10T12:00:00.000Z',
        })),
      });
      const responses = await prisma.engagementResponse.findMany({
        where: { pulseId: commented.id },
        orderBy: { id: 'asc' },
      });
      for (const [index, response] of responses.entries())
        await prisma.engagementResponse.update({
          where: { id: response.id },
          data: { comment: ['echo', 'delta', 'charlie', 'bravo', 'alpha'][index] },
        });
      expect((await analytics('hr@anon.test', commented.id)).comments).toEqual([
        'alpha',
        'bravo',
        'charlie',
        'delta',
        'echo',
      ]);
    });

    it('accepts no new responses on a closed or lapsed pulse', async () => {
      const lapsed = await pulseFixture({
        status: 'OPEN',
        opensAt: '2026-08-01T00:00:00.000Z',
        closesAt: '2026-08-31T12:00:00.000Z',
        minimumResponses: 3,
        responses: [],
      });
      const cookie = await employeeCookie('late@anon.test');
      for (const pulseId of [closedPulseId, lapsed.id]) {
        const before = await prisma.engagementResponse.count({ where: { pulseId } });
        await request(server)
          .post(`/api/v1/engagement/pulses/${pulseId}/respond`)
          .set('Cookie', cookie)
          .send({ score: 1 })
          .expect(400);
        expect(await prisma.engagementResponse.count({ where: { pulseId } })).toBe(before);
      }
    });
  });

  it('reports the same whole-pulse aggregate for every range containing the pulse close', async () => {
    const expected = { responseCount: 8, averageScore: 3.13, date: '2026-09-30' };
    expect(await trend('ceo@anon.test', '2026-09-01', '2026-09-30')).toMatchObject(expected);
    expect(await trend('ceo@anon.test', '2026-09-15', '2026-10-15')).toMatchObject(expected);
    expect(await trend('ceo@anon.test', '2026-09-30', '2026-09-30')).toMatchObject(expected);
  });

  it('never returns a partial aggregate for a range that ends before the pulse closes', async () => {
    // The two adjacent ranges of the attack: n=5 before the sixth response, n=6 after it.
    expect(await trend('hod-a@anon.test', '2026-09-01', '2026-09-15')).toBeUndefined();
    expect(await trend('hod-a@anon.test', '2026-09-01', '2026-09-25')).toBeUndefined();
  });

  it('keeps the department aggregate whole, and withholds it below the threshold', async () => {
    expect(await trend('hod-a@anon.test', '2026-09-20', '2026-10-05')).toMatchObject({
      responseCount: 6,
      averageScore: 3.5,
    });
    // Department B holds 2 responses, under the minimum of 5, so its aggregate is withheld.
    expect(await trend('hod-b@anon.test', '2026-09-01', '2026-09-30')).toBeUndefined();
  });

  it('does not reveal response timing through the trend date', async () => {
    expect((await trend('hr@anon.test', '2026-09-01', '2026-09-30'))?.date).toBe('2026-09-30');
  });

  it('withholds a pulse still collecting responses, even above its threshold', async () => {
    const open = await pulseFixture({
      status: 'OPEN',
      opensAt: '2026-09-01T00:00:00.000Z',
      closesAt: '2099-12-31T00:00:00.000Z',
      minimumResponses: 3,
      responses: Array.from({ length: 4 }, () => ({
        departmentId: departmentAId,
        score: 5,
        createdAt: '2026-09-10T12:00:00.000Z',
      })),
    });
    expect(await trend('ceo@anon.test', '2026-09-01', '2026-09-30', open.id)).toBeUndefined();
  });

  it('includes a pulse past its close date, which can no longer accept responses', async () => {
    const lapsed = await pulseFixture({
      status: 'OPEN',
      opensAt: '2026-08-01T00:00:00.000Z',
      closesAt: '2026-08-31T12:00:00.000Z',
      minimumResponses: 3,
      responses: Array.from({ length: 3 }, () => ({
        departmentId: departmentAId,
        score: 2,
        createdAt: '2026-08-10T12:00:00.000Z',
      })),
    });
    expect(await trend('ceo@anon.test', '2026-08-01', '2026-08-31', lapsed.id)).toMatchObject({
      responseCount: 3,
      averageScore: 2,
    });
  });

  it('dates an early-closed pulse on the day it closed, so it reaches the trend', async () => {
    const early = await pulseFixture({
      status: 'OPEN',
      opensAt: '2026-09-01T00:00:00.000Z',
      closesAt: '2099-12-31T00:00:00.000Z',
      minimumResponses: 3,
      responses: Array.from({ length: 3 }, () => ({
        departmentId: departmentAId,
        score: 3,
        createdAt: '2026-09-10T12:00:00.000Z',
      })),
    });
    await request(server)
      .patch(`/api/v1/engagement/pulses/${early.id}`)
      .set('Cookie', await cookieFor('hr@anon.test'))
      .send({ status: 'CLOSED' })
      .expect(200);
    const stored = await prisma.engagementPulse.findUniqueOrThrow({ where: { id: early.id } });
    expect(stored.closesAt.getTime()).toBeLessThanOrEqual(Date.now());
    const response = await request(server)
      .get('/api/v1/insights/workforce')
      .set('Cookie', await cookieFor('ceo@anon.test'))
      .expect(200);
    expect((response.body.trends.engagement as TrendPoint[]).find((point) => point.pulseId === early.id)).toMatchObject(
      {
        responseCount: 3,
        averageScore: 3,
      },
    );
  });
});
