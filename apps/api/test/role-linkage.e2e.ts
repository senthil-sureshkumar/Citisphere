import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { verifyWebhook } from '../src/webhooks/webhook-signing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eDatabase, type E2eDatabase } from './e2e-database';

type Status = 'ACTIVE' | 'LEAVE_OF_ABSENCE' | 'PREBOARDING' | 'OFFBOARDED';
type Roles = { role: 'HR' | 'EXECUTIVE'; scope: 'ORGANIZATION' }[];

/** HR and Executive actions must reach the right Employee login, and only that one. */
describe('role linkage inside one company (API + PostgreSQL)', () => {
  const password = 'Consistency-E2E-Password-2026!';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.WEBHOOKS_ALLOW_LOCAL = 'true';
    process.env.SESSION_COOKIE_NAME = 'citisphere_consistency_session';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = 'e2e-only-engagement-secret-at-least-32-characters';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();

    await company('alpha-co', 'Alpha Co', [
      ['hr@alpha.test', 'ACTIVE', [{ role: 'HR', scope: 'ORGANIZATION' }]],
      ['hr2@alpha.test', 'ACTIVE', [{ role: 'HR', scope: 'ORGANIZATION' }]],
      ['ceo@alpha.test', 'ACTIVE', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION' }]],
      ['olivia@alpha.test', 'ACTIVE', []],
      ['noah@alpha.test', 'ACTIVE', []],
    ]);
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

  const api = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, cookie: string) =>
    request(server)[method](`/api/v1${path}`).set('Cookie', cookie);
  const alpha = (email: string) => cookieFor('alpha-co', `${email}@alpha.test`);
  const idOf = async (email: string) =>
    (await prisma.employee.findFirstOrThrow({ where: { workEmail: `${email}@alpha.test` } })).id;
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const titles = (rows: { title?: string }[]) => rows.map((row) => row.title);

  it('shows a goal HR assigns in the employee login, and nowhere else', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const created = await api('post', '/talent/goals', hr)
      .send({ employeeId: await idOf('olivia'), title: 'Ship the Q1 report', description: 'Own it', targetDate: in30 })
      .expect(201);
    expect(
      (await api('get', '/talent/goals?scope=mine', olivia).expect(200)).body.map((g: { id: string }) => g.id),
    ).toContain(created.body.id);
    expect((await api('get', '/talent/goals', olivia).expect(200)).body.map((g: { id: string }) => g.id)).toContain(
      created.body.id,
    );
    expect(titles((await api('get', '/talent/goals?scope=mine', noah).expect(200)).body)).not.toContain(
      'Ship the Q1 report',
    );
    expect(titles((await api('get', '/talent/goals', noah).expect(200)).body)).not.toContain('Ship the Q1 report');
    expect(titles((await api('get', '/talent/goals', hr).expect(200)).body)).toContain('Ship the Q1 report');
    // The employee records progress and HR sees it.
    await api('patch', `/talent/goals/${created.body.id}`, olivia).send({ progress: 40 }).expect(200);
    const seenByHr = (await api('get', '/talent/goals', hr).expect(200)).body.find(
      (g: { id: string }) => g.id === created.body.id,
    );
    expect(seenByHr.progress).toBe(40);
  });

  it('shows a goal an employee sets for themselves to HR, and lets nobody else change it', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const mine = await api('post', '/talent/goals/mine', olivia)
      .send({
        title: 'Learn the payroll flow',
        description: 'Self set',
        successCriteria: 'Pass the quiz',
        targetDate: in30,
      })
      .expect(201);
    expect(titles((await api('get', '/talent/goals', hr).expect(200)).body)).toContain('Learn the payroll flow');
    await api('patch', `/talent/goals/${mine.body.id}`, noah)
      .send({ progress: 99 })
      .expect((r) => expect([403, 404]).toContain(r.status));
  });

  it('keeps goal assignment to HR', async () => {
    const olivia = await alpha('olivia');
    const ceo = await alpha('ceo');
    const body = { employeeId: await idOf('noah'), title: 'Not allowed', description: 'x', targetDate: in30 };
    await api('post', '/talent/goals', olivia).send(body).expect(403);
    await api('post', '/talent/goals', ceo).send(body).expect(403);
  });

  it('shows a review HR starts in the employee login only', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const review = await api('post', '/talent/reviews', hr)
      .send({ employeeId: await idOf('olivia'), cycleName: '2026 annual', dueDate: in30 })
      .expect(201);
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    expect(ids((await api('get', '/talent/reviews?scope=mine', olivia).expect(200)).body)).toContain(review.body.id);
    expect(ids((await api('get', '/talent/reviews', noah).expect(200)).body)).not.toContain(review.body.id);
    await api('post', '/talent/reviews', olivia)
      .send({ employeeId: await idOf('noah'), cycleName: 'x', dueDate: in30 })
      .expect(403);
  });

  it('shows published courses to employees, hides drafts, and shows HR enrolments in the employee login', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const published = await api('post', '/talent/courses', hr)
      .send({ title: 'Data handling', description: 'Basics', durationMinutes: 30 })
      .expect(201);
    await api('post', '/talent/courses', hr)
      .send({ title: 'Secret draft', description: 'Hidden', durationMinutes: 30, status: 'DRAFT' })
      .expect(201);
    expect(titles((await api('get', '/talent/courses', olivia).expect(200)).body)).toContain('Data handling');
    expect(titles((await api('get', '/talent/courses', olivia).expect(200)).body)).not.toContain('Secret draft');
    await api('post', '/talent/enrollments', hr)
      .send({ courseId: published.body.id, employeeId: await idOf('olivia') })
      .expect(201);
    const seen = (await api('get', '/talent/courses?scope=mine', olivia).expect(200)).body.find(
      (c: { id: string }) => c.id === published.body.id,
    );
    expect(seen.enrollments).toHaveLength(1);
    const notSeen = (await api('get', '/talent/courses?scope=mine', noah).expect(200)).body.find(
      (c: { id: string }) => c.id === published.body.id,
    );
    expect(notSeen.enrollments).toHaveLength(0);
    await api('post', '/talent/enrollments', olivia)
      .send({ courseId: published.body.id, employeeId: await idOf('noah') })
      .expect(403);
  });

  it('carries a leave request from the employee to HR and the decision back to the employee', async () => {
    const hr = await alpha('hr');
    const hr2 = await alpha('hr2');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const ceo = await alpha('ceo');
    const policy = await api('post', '/leave/policies', hr)
      .send({ code: 'ANNUAL', name: 'Annual leave', annualDays: 20 })
      .expect(201);
    // Leave counts working days, so ask for a Monday and the Tuesday after it, at least two weeks out.
    const monday = new Date(Date.now() + 14 * 86_400_000);
    while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
    const start = monday.toISOString().slice(0, 10);
    const end = new Date(monday.getTime() + 86_400_000).toISOString().slice(0, 10);
    const created = await api('post', '/leave/requests', olivia)
      .send({ policyId: policy.body.id, startDate: start, endDate: end, reason: 'Family event' })
      .expect(201);
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    expect(ids((await api('get', '/leave/requests', hr).expect(200)).body)).toContain(created.body.id);
    expect(ids((await api('get', '/leave/requests', noah).expect(200)).body)).not.toContain(created.body.id);
    // Only HR decides; an employee cannot decide their own or anyone else's.
    await api('patch', `/leave/requests/${created.body.id}/decision`, olivia)
      .send({ decision: 'APPROVED', note: '' })
      .expect(403);
    await api('patch', `/leave/requests/${created.body.id}/decision`, noah)
      .send({ decision: 'APPROVED', note: '' })
      .expect(403);
    await api('patch', `/leave/requests/${created.body.id}/decision`, ceo)
      .send({ decision: 'APPROVED', note: '' })
      .expect(403);
    await api('patch', `/leave/requests/${created.body.id}/decision`, hr)
      .send({ decision: 'APPROVED', note: 'Enjoy' })
      .expect(200);
    const mine = (await api('get', '/leave/requests?scope=mine', olivia).expect(200)).body.find(
      (r: { id: string }) => r.id === created.body.id,
    );
    expect(mine.status).toBe('APPROVED');
    // HR cannot decide their own request; another HR colleague can.
    const own = await api('post', '/leave/requests', hr)
      .send({ policyId: policy.body.id, startDate: start, endDate: end, reason: 'HR own' })
      .expect(201);
    await api('patch', `/leave/requests/${own.body.id}/decision`, hr)
      .send({ decision: 'APPROVED', note: '' })
      .expect(403);
    await api('patch', `/leave/requests/${own.body.id}/decision`, hr2)
      .send({ decision: 'APPROVED', note: '' })
      .expect(200);
  });

  it('carries a service request from the employee to HR and the answer back', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    const created = await api('post', '/service-requests', olivia)
      .send({ category: 'Payroll', subject: 'Payslip query', description: 'Please check my allowance' })
      .expect(201);
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    expect(ids((await api('get', '/service-requests', hr).expect(200)).body)).toContain(created.body.id);
    expect(ids((await api('get', '/service-requests', noah).expect(200)).body)).not.toContain(created.body.id);
    await api('patch', `/service-requests/${created.body.id}`, noah)
      .send({ status: 'RESOLVED' })
      .expect((r) => expect([403, 404]).toContain(r.status));
    await api('patch', `/service-requests/${created.body.id}`, hr)
      .send({ status: 'RESOLVED', resolutionNote: 'Fixed' })
      .expect(200);
    const mine = (await api('get', '/service-requests?scope=mine', olivia).expect(200)).body.find(
      (r: { id: string }) => r.id === created.body.id,
    );
    expect(mine.status).toBe('RESOLVED');
    expect(mine.resolutionNote).toBe('Fixed');
  });

  it('keeps the employee directory with HR: an Executive and an Employee see only their own record', async () => {
    const hr = await alpha('hr');
    const ceo = await alpha('ceo');
    const olivia = await alpha('olivia');
    const noahId = await idOf('noah');
    expect((await api('get', '/people', hr).expect(200)).body.length).toBe(5);
    for (const cookie of [ceo, olivia]) {
      const rows = (await api('get', '/people', cookie).expect(200)).body as { workEmail: string }[];
      expect(rows).toHaveLength(1);
      await api('get', `/people/${noahId}`, cookie).expect(404);
    }
    expect((await api('get', '/people', ceo).expect(200)).body[0].workEmail).toBe('ceo@alpha.test');
    // An Executive still sees aggregate workforce numbers.
    await api('get', '/insights/summary', ceo).expect(200);
  });

  it('lets HR define shifts and assign them, shows the shift to the employee, and keeps location optional', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    const noah = await alpha('noah');
    await api('post', '/attendance/shifts', olivia).send({ name: 'Day', start: '09:00', end: '18:00' }).expect(403);
    await api('post', '/attendance/shifts', hr).send({ name: 'Bad', start: '18:00', end: '09:00' }).expect(400);
    const shift = (
      await api('post', '/attendance/shifts', hr)
        .send({ name: 'Day', start: '00:00', end: '23:59', graceMinutes: 0 })
        .expect(201)
    ).body;
    await api('post', '/attendance/shifts', hr).send({ name: 'day', start: '09:00', end: '18:00' }).expect(409);
    await api('put', '/attendance/shift-assignments', olivia)
      .send({ shiftId: shift.id, employeeIds: [await idOf('olivia')] })
      .expect(403);
    await api('put', '/attendance/shift-assignments', hr)
      .send({ shiftId: shift.id, employeeIds: [await idOf('olivia')] })
      .expect(200);

    expect((await api('get', '/attendance/my-shift', olivia).expect(200)).body.name).toBe('Day');
    expect((await api('get', '/attendance/my-shift', noah).expect(200)).body).toEqual({});

    await api('post', '/attendance/check-in', olivia).send({ latitude: 13.0827 }).expect(400);
    await api('post', '/attendance/check-in', olivia).send({ latitude: 13.08268, longitude: 80.27071 }).expect(201);
    const today = (await api('get', '/attendance/today', olivia).expect(200)).body;
    expect(Number(today.checkInLatitude)).toBeCloseTo(13.083, 3);
    expect(today.metrics).toMatchObject({ earlyLeaveMinutes: 0, overtimeMinutes: 0, workedMinutes: null });
    await api('post', '/attendance/check-in', noah).send({}).expect(201);
    expect((await api('get', '/attendance/today', noah).expect(200)).body.checkInLatitude).toBeNull();

    expect((await api('get', '/attendance/shifts', hr).expect(200)).body[0].employeeCount).toBe(1);
    await api('delete', `/attendance/shifts/${shift.id}`, hr).expect(200);
    expect((await prisma.employee.findFirstOrThrow({ where: { workEmail: 'olivia@alpha.test' } })).shiftId).toBeNull();
  });

  it('opens a new year of leave balances from the yearly allowance, with no carry-over', async () => {
    const hr = await alpha('hr');
    const noah = await alpha('noah');
    const noahId = await idOf('noah');
    const policy = await prisma.leavePolicy.findFirstOrThrow({ where: { code: 'ANNUAL' } });
    const year = new Date().getUTCFullYear();
    const balanceFor = (y: number) =>
      prisma.leaveBalance.findFirst({ where: { employeeId: noahId, policyId: policy.id, year: y } });
    const mondayInJune = (y: number) => {
      const date = new Date(Date.UTC(y, 5, 1));
      while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
      return date.toISOString().slice(0, 10);
    };
    const book = (day: string) =>
      api('post', '/leave/requests', noah).send({ policyId: policy.id, startDate: day, endDate: day, reason: 'Trip' });

    // 1 January: nothing exists yet for the year that has just started.
    await prisma.leaveBalance.deleteMany({ where: { employeeId: noahId, policyId: policy.id } });
    const listed = (await api('get', '/leave/balances', noah).expect(200)).body;
    expect(listed.filter((b: { policyId: string }) => b.policyId === policy.id)).toHaveLength(1);
    expect(Number((await balanceFor(year))!.used)).toBe(0);

    await book(mondayInJune(year + 1)).expect(201);
    const next = (await balanceFor(year + 1))!;
    expect([Number(next.entitled), Number(next.pending), Number(next.used)]).toEqual([
      policy.annualDays.toNumber(),
      1,
      0,
    ]);

    // The list stays on the current year, so screens do not show each leave type twice.
    const rows = (await api('get', '/leave/balances', noah).expect(200)).body;
    expect(rows.every((b: { year: number }) => b.year === year)).toBe(true);

    await api('patch', `/leave/policies/${policy.id}`, hr).send({ annualDays: 22 }).expect(200);
    expect(Number((await balanceFor(year + 1))!.entitled)).toBe(22);

    await book(mondayInJune(year + 2)).expect(404);
  });

  it('refuses a phone number that is not one, and accepts real formats or an empty field', async () => {
    const noah = await alpha('noah');
    const save = (body: Record<string, string>) =>
      api('put', `/people/${noahId}/contact`, noah).send({ ...body, reason: 'Self-service update' });
    const noahId = await idOf('noah');
    for (const phone of ['abc!!!', 'x', '12345', '------']) {
      await save({ phone }).expect(400);
      await save({ emergencyContactPhone: phone }).expect(400);
    }
    for (const phone of ['+91 90000 00103', '(080) 2345-6789', '9000000000', ''])
      await save({ phone, emergencyContactPhone: phone }).expect(200);
  });

  it('lets only HR manage webhooks, refuses unsafe URLs, and signs what it sends', async () => {
    const hr = await alpha('hr');
    const olivia = await alpha('olivia');
    await api('get', '/webhooks', olivia).expect(403);
    await api('post', '/webhooks', olivia)
      .send({ url: 'https://example.com/h', events: ['leave.approved'] })
      .expect(403);

    const received: { headers: Record<string, string | string[] | undefined>; body: string }[] = [];
    const receiver = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.writeHead(204).end();
      });
    });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;
    try {
      const created = (
        await api('post', '/webhooks', hr)
          .send({ url, events: ['leave.approved', 'webhook.test'] })
          .expect(201)
      ).body;
      expect(created.secret).toMatch(/^whsec_/);
      expect(JSON.stringify((await api('get', '/webhooks', hr).expect(200)).body)).not.toContain(created.secret);

      const test = (await api('post', `/webhooks/${created.id}/test`, hr).expect(201)).body;
      expect(test).toMatchObject({ success: true, responseStatus: 204 });
      const delivery = received[0]!;
      expect(
        verifyWebhook(
          created.secret,
          String(delivery.headers['x-citisphere-timestamp']),
          delivery.body,
          String(delivery.headers['x-citisphere-signature']),
        ),
      ).toBe(true);
      expect(JSON.parse(delivery.body).event).toBe('webhook.test');

      // A real event: approving a leave request reaches the receiver without delaying the approval.
      const monday = new Date(Date.now() + 28 * 86_400_000);
      while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
      const day = monday.toISOString().slice(0, 10);
      const policy = (
        await api('post', '/leave/policies', hr)
          .send({ code: 'HOOK', name: 'Webhook leave', annualDays: 5 })
          .expect(201)
      ).body;
      const leave = await api('post', '/leave/requests', await alpha('noah'))
        .send({ policyId: policy.id, startDate: day, endDate: day, reason: 'Webhook check' })
        .expect(201);
      await api('patch', `/leave/requests/${leave.body.id}/decision`, hr)
        .send({ decision: 'APPROVED', note: 'ok' })
        .expect(200);
      for (let i = 0; i < 30 && received.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
      expect(JSON.parse(received[1]!.body).event).toBe('leave.approved');
    } finally {
      await new Promise((resolve) => receiver.close(resolve));
    }
  });

  it('refuses webhook URLs that point inside the network', async () => {
    process.env.WEBHOOKS_ALLOW_LOCAL = 'false';
    try {
      const hr = await alpha('hr');
      await api('post', '/webhooks', hr)
        .send({ url: 'https://169.254.169.254/latest', events: ['leave.approved'] })
        .expect(400);
      await api('post', '/webhooks', hr)
        .send({ url: 'http://example.com/h', events: ['leave.approved'] })
        .expect(400);
      await api('post', '/webhooks', hr)
        .send({ url: 'https://8.8.8.8/h', events: ['payroll.paid'] })
        .expect(400);
    } finally {
      process.env.WEBHOOKS_ALLOW_LOCAL = 'true';
    }
  });

  it('never lets another company see or change any of it', async () => {
    const betaHr = await cookieFor('beta-co', 'hr@beta.test');
    const betaEmployee = await cookieFor('beta-co', 'employee@beta.test');
    for (const path of ['/talent/goals', '/talent/reviews', '/leave/requests', '/service-requests']) {
      expect((await api('get', path, betaHr).expect(200)).body).toEqual([]);
      expect((await api('get', path, betaEmployee).expect(200)).body).toEqual([]);
    }
    await api('post', '/talent/goals', betaHr)
      .send({ employeeId: await idOf('olivia'), title: 'Cross tenant', description: 'x', targetDate: in30 })
      .expect(404);
  });
});
