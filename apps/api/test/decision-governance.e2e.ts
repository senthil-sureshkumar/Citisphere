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

type Principal = { userId: string; email: string; employeeId: string };

/**
 * Real API + PostgreSQL verification of the decision chain's governance rules:
 * Plan -> Executive decision -> Recruitment Demand -> Opening -> Offer -> Hire.
 */
describe('decision chain governance (API + PostgreSQL)', () => {
  const password = 'Governance-E2E-Password-2026!';
  const slug = 'governance-org';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let organizationId: string;
  let departmentAId: string;
  let departmentBId: string;
  let hr: Principal;
  let departmentExecutive: Principal;
  let organizationExecutive: Principal;
  let secondOrganizationExecutive: Principal;
  let dualRoleHrExecutive: Principal;
  const cookies = new Map<string, string>();
  let sequence = 0;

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

    const organization = await prisma.organization.create({ data: { name: 'Governance Org', slug } });
    organizationId = organization.id;
    const [departmentA, departmentB] = await Promise.all([
      prisma.department.create({ data: { organizationId, code: 'A', name: 'Department A' } }),
      prisma.department.create({ data: { organizationId, code: 'B', name: 'Department B' } }),
    ]);
    departmentAId = departmentA.id;
    departmentBId = departmentB.id;

    hr = await principal('hr@gov.test', departmentBId, [{ role: 'HR', scope: 'ORGANIZATION' }]);
    departmentExecutive = await principal('hod@gov.test', departmentAId, [
      { role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: departmentAId },
    ]);
    organizationExecutive = await principal('ceo@gov.test', departmentBId, [
      { role: 'EXECUTIVE', scope: 'ORGANIZATION' },
    ]);
    secondOrganizationExecutive = await principal('coo@gov.test', departmentBId, [
      { role: 'EXECUTIVE', scope: 'ORGANIZATION' },
    ]);
    dualRoleHrExecutive = await principal('dual@gov.test', departmentBId, [
      { role: 'HR', scope: 'ORGANIZATION' },
      { role: 'EXECUTIVE', scope: 'ORGANIZATION' },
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

  async function principal(
    email: string,
    departmentId: string,
    assignments: { role: 'HR' | 'EXECUTIVE'; scope: 'ORGANIZATION' | 'DEPARTMENT'; departmentId?: string }[],
  ): Promise<Principal> {
    const user = await prisma.user.create({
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
            ...assignments.map((entry) => ({ organizationId, ...entry })),
          ],
        },
      },
      include: { employee: true },
    });
    return { userId: user.id, email, employeeId: user.employee!.id };
  }

  async function cookieFor(subject: Principal) {
    const cached = cookies.get(subject.email);
    if (cached) return cached;
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: slug, email: subject.email, password })
      .expect(201);
    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    cookies.set(subject.email, cookie);
    return cookie;
  }

  /** A draft plan created straight in the database, optionally already submitted. */
  async function planFixture(
    author: Principal,
    options: {
      status?: 'DRAFT' | 'SUBMITTED' | 'APPROVED';
      departmentId?: string | null;
      gap?: number;
    } = {},
  ) {
    const status = options.status ?? 'SUBMITTED';
    const gap = options.gap ?? 2;
    sequence += 1;
    const plan = await prisma.workforcePlan.create({
      data: {
        organizationId,
        departmentId: options.departmentId === undefined ? departmentAId : options.departmentId,
        name: `Plan ${sequence}`,
        planningPeriodStart: new Date('2027-01-01T00:00:00.000Z'),
        planningPeriodEnd: new Date('2027-12-31T00:00:00.000Z'),
        baselineDate: new Date('2026-10-01T00:00:00.000Z'),
        currentHeadcount: 3,
        targetHeadcount: 3 + gap,
        requiredChange: gap,
        workforceGap: gap,
        baselineSnapshot: { source: 'governance-e2e' },
        ownerUserId: author.userId,
        createdByUserId: author.userId,
        status,
        approvalState: status === 'SUBMITTED' ? 'PENDING' : status === 'APPROVED' ? 'APPROVED' : 'NOT_SUBMITTED',
      },
    });
    return plan;
  }

  /** Approved plan -> demand -> open opening, created directly for recruitment scenarios. */
  async function openingFixture(headcount = 1) {
    const plan = await planFixture(hr, { status: 'APPROVED', gap: headcount });
    const demand = await prisma.recruitmentDemand.create({
      data: {
        organizationId,
        departmentId: departmentAId,
        workforcePlanId: plan.id,
        requiredHeadcount: headcount,
        createdByUserId: hr.userId,
      },
    });
    const opening = await prisma.jobOpening.create({
      data: {
        organizationId,
        departmentId: departmentAId,
        recruitmentDemandId: demand.id,
        title: 'Governed Engineer',
        description: 'Governed opening',
        location: 'Remote',
        employmentType: 'Full-time',
        headcount,
        status: 'OPEN',
        createdByUserId: hr.userId,
      },
    });
    return { plan, demand, opening };
  }

  async function applicationFixture(jobOpeningId: string, stage: 'INTERVIEW' | 'OFFER' = 'OFFER') {
    sequence += 1;
    const candidate = await prisma.candidate.create({
      data: {
        organizationId,
        firstName: 'Candidate',
        lastName: `${sequence}`,
        email: `candidate-${sequence}@gov.test`,
        source: 'Governance E2E',
      },
    });
    return prisma.jobApplication.create({
      data: { organizationId, jobOpeningId, candidateId: candidate.id, stage },
    });
  }

  function convert(applicationId: string, employeeNumber: string) {
    return cookieFor(hr).then((cookie) =>
      request(server)
        .post(`/api/v1/recruitment/applications/${applicationId}/convert`)
        .set('Cookie', cookie)
        .send({ employeeNumber, startDate: '2027-02-01', departmentId: departmentAId }),
    );
  }

  describe('separation of duties on plan approval', () => {
    it('prevents an Executive approving a plan they authored', async () => {
      const plan = await planFixture(organizationExecutive);
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/approve`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .send({ reason: 'Approving my own plan' })
        .expect(403);
      expect(await prisma.workforcePlan.findUniqueOrThrow({ where: { id: plan.id } })).toMatchObject({
        status: 'SUBMITTED',
        decisionByUserId: null,
      });
    });

    it('prevents a Department Executive approving their own plan and lets the Organization Executive decide it', async () => {
      const authorCookie = await cookieFor(departmentExecutive);
      const created = await request(server).post('/api/v1/workforce-plans').set('Cookie', authorCookie).send({
        name: 'Department-authored plan',
        planningPeriodStart: '2027-01-01',
        planningPeriodEnd: '2027-06-30',
        baselineDate: '2026-11-01',
        targetHeadcount: 4,
      });
      // A history-coverage rejection would make this scenario meaningless, so fall back to a stored draft.
      const planId =
        created.status === 201
          ? (created.body.id as string)
          : (await planFixture(departmentExecutive, { status: 'DRAFT' })).id;
      await request(server)
        .post(`/api/v1/workforce-plans/${planId}/submit`)
        .set('Cookie', authorCookie)
        .send({})
        .expect(201);
      await request(server)
        .post(`/api/v1/workforce-plans/${planId}/approve`)
        .set('Cookie', authorCookie)
        .send({ reason: 'Approving my own department plan' })
        .expect(403);
      const approved = await request(server)
        .post(`/api/v1/workforce-plans/${planId}/approve`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .send({ reason: 'Independent organization approval' })
        .expect(201);
      expect(approved.body).toMatchObject({ status: 'APPROVED', decisionByUserId: organizationExecutive.userId });
    });

    it('prevents approval by an Executive who submitted or edited a plan someone else authored', async () => {
      const submittedByExecutive = await planFixture(hr, { status: 'DRAFT' });
      const executiveCookie = await cookieFor(organizationExecutive);
      await request(server)
        .post(`/api/v1/workforce-plans/${submittedByExecutive.id}/submit`)
        .set('Cookie', executiveCookie)
        .send({})
        .expect(201);
      await request(server)
        .post(`/api/v1/workforce-plans/${submittedByExecutive.id}/approve`)
        .set('Cookie', executiveCookie)
        .send({ reason: 'I submitted this' })
        .expect(403);

      const editedByExecutive = await planFixture(hr, { status: 'DRAFT' });
      await request(server)
        .patch(`/api/v1/workforce-plans/${editedByExecutive.id}`)
        .set('Cookie', executiveCookie)
        .send({ targetHeadcount: 9 })
        .expect(200);
      await request(server)
        .post(`/api/v1/workforce-plans/${editedByExecutive.id}/submit`)
        .set('Cookie', await cookieFor(hr))
        .send({})
        .expect(201);
      await request(server)
        .post(`/api/v1/workforce-plans/${editedByExecutive.id}/approve`)
        .set('Cookie', executiveCookie)
        .send({ reason: 'I changed the target' })
        .expect(403);
      await request(server)
        .post(`/api/v1/workforce-plans/${editedByExecutive.id}/approve`)
        .set('Cookie', await cookieFor(secondOrganizationExecutive))
        .send({ reason: 'Independent reviewer' })
        .expect(201);
    });

    it('prevents a dual HR + Executive user approving what they prepared as HR', async () => {
      const plan = await planFixture(dualRoleHrExecutive);
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/approve`)
        .set('Cookie', await cookieFor(dualRoleHrExecutive))
        .send({ reason: 'Wearing my other hat' })
        .expect(403);
    });

    it('still lets an independent Executive approve an HR-prepared plan, and denies HR', async () => {
      const plan = await planFixture(hr);
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/approve`)
        .set('Cookie', await cookieFor(hr))
        .send({ reason: 'HR must not decide' })
        .expect(403);
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/approve`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .send({ reason: 'Independent decision' })
        .expect(201);
      const audit = await prisma.auditLog.findMany({
        where: { organizationId, resourceType: 'WorkforcePlan', resourceId: plan.id },
      });
      expect(audit.map((entry) => entry.action)).toContain('WORKFORCE_PLAN_APPROVED');
    });

    it('tells each viewer whether they may decide the plan', async () => {
      const plan = await planFixture(organizationExecutive);
      const asAuthor = await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .expect(200);
      expect(asAuthor.body.decisionEligibility).toMatchObject({ canApprove: false, canReject: true });
      expect(asAuthor.body.decisionEligibility.reason).toMatch(/authored|independent/i);
      const asReviewer = await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}`)
        .set('Cookie', await cookieFor(secondOrganizationExecutive))
        .expect(200);
      expect(asReviewer.body.decisionEligibility).toMatchObject({ canApprove: true, canReject: true });
      const asHr = await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}`)
        .set('Cookie', await cookieFor(hr))
        .expect(200);
      expect(asHr.body.decisionEligibility).toMatchObject({ canApprove: false, canReject: false });
    });
  });

  describe('plan state integrity', () => {
    it('does not let an edit disturb a submitted plan while it is being decided', async () => {
      const plan = await planFixture(hr);
      const executive = await cookieFor(organizationExecutive);
      const hrCookie = await cookieFor(hr);
      const responses = await Promise.all([
        request(server)
          .post(`/api/v1/workforce-plans/${plan.id}/approve`)
          .set('Cookie', executive)
          .send({ reason: 'Approved' }),
        request(server)
          .patch(`/api/v1/workforce-plans/${plan.id}`)
          .set('Cookie', hrCookie)
          .send({ targetHeadcount: 99 }),
      ]);
      expect(responses[0].status).toBe(201);
      expect(responses[1].status).toBe(409);
      expect(await prisma.workforcePlan.findUniqueOrThrow({ where: { id: plan.id } })).toMatchObject({
        status: 'APPROVED',
        targetHeadcount: plan.targetHeadcount,
      });
    });

    it('refuses to archive an approved plan whose recruitment demand is still being executed', async () => {
      const { plan, demand } = await openingFixture(1);
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/archive`)
        .set('Cookie', await cookieFor(hr))
        .send({ reason: 'Tidying up' })
        .expect(409);
      expect(await prisma.workforcePlan.findUniqueOrThrow({ where: { id: plan.id } })).toMatchObject({
        status: 'APPROVED',
      });
      await prisma.recruitmentDemand.update({ where: { id: demand.id }, data: { status: 'FULFILLED' } });
      await request(server)
        .post(`/api/v1/workforce-plans/${plan.id}/archive`)
        .set('Cookie', await cookieFor(hr))
        .send({ reason: 'Plan completed' })
        .expect(201);
    });

    it('creates recruitment demand only from an approved positive-gap plan, once', async () => {
      const cookie = await cookieFor(hr);
      const draft = await planFixture(hr, { status: 'DRAFT' });
      await request(server)
        .post(`/api/v1/recruitment/demands/from-workforce-plan/${draft.id}`)
        .set('Cookie', cookie)
        .expect(409);
      const noGap = await planFixture(hr, { status: 'APPROVED', gap: 0 });
      await request(server)
        .post(`/api/v1/recruitment/demands/from-workforce-plan/${noGap.id}`)
        .set('Cookie', cookie)
        .expect(400);
      const approved = await planFixture(hr, { status: 'APPROVED', gap: 3 });
      const responses = await Promise.all([
        request(server).post(`/api/v1/recruitment/demands/from-workforce-plan/${approved.id}`).set('Cookie', cookie),
        request(server).post(`/api/v1/recruitment/demands/from-workforce-plan/${approved.id}`).set('Cookie', cookie),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expect(await prisma.recruitmentDemand.count({ where: { workforcePlanId: approved.id } })).toBe(1);
    });
  });

  describe('recruitment execution integrity', () => {
    it('converts one application once under concurrency and leaves no partial records', async () => {
      const { opening } = await openingFixture(2);
      const application = await applicationFixture(opening.id);
      const responses = await Promise.all([convert(application.id, 'DOUBLE-1'), convert(application.id, 'DOUBLE-2')]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expect(await prisma.employee.count({ where: { employeeNumber: { in: ['DOUBLE-1', 'DOUBLE-2'] } } })).toBe(1);
      const stored = await prisma.jobApplication.findUniqueOrThrow({ where: { id: application.id } });
      expect(stored.stage).toBe('HIRED');
      expect(stored.employeeId).toBeTruthy();
    });

    it('does not let a rejection overwrite a concurrent hire', async () => {
      const { opening } = await openingFixture(1);
      const application = await applicationFixture(opening.id);
      const cookie = await cookieFor(hr);
      const [converted, rejected] = await Promise.all([
        convert(application.id, 'RACE-HIRE-1'),
        request(server)
          .patch(`/api/v1/recruitment/applications/${application.id}/stage`)
          .set('Cookie', cookie)
          .send({ stage: 'REJECTED' }),
      ]);
      const stored = await prisma.jobApplication.findUniqueOrThrow({ where: { id: application.id } });
      const employeeCount = await prisma.employee.count({ where: { employeeNumber: 'RACE-HIRE-1' } });
      // Either order is legitimate, but the outcome must be coherent.
      if (stored.stage === 'HIRED') {
        expect(converted.status).toBe(201);
        expect(employeeCount).toBe(1);
        expect(stored.employeeId).toBeTruthy();
        expect(rejected.status).toBeGreaterThanOrEqual(400);
      } else {
        expect(stored.stage).toBe('REJECTED');
        expect(rejected.status).toBe(200);
        expect(employeeCount).toBe(0);
        expect(converted.status).toBeGreaterThanOrEqual(400);
      }
    });

    it('refuses offers beyond the approved opening capacity and reports capacity without candidate PII', async () => {
      const { opening, demand, plan } = await openingFixture(1);
      const first = await applicationFixture(opening.id, 'INTERVIEW');
      const second = await applicationFixture(opening.id, 'INTERVIEW');
      const cookie = await cookieFor(hr);
      await request(server)
        .patch(`/api/v1/recruitment/applications/${first.id}/stage`)
        .set('Cookie', cookie)
        .send({ stage: 'OFFER' })
        .expect(200);
      const blocked = await request(server)
        .patch(`/api/v1/recruitment/applications/${second.id}/stage`)
        .set('Cookie', cookie)
        .send({ stage: 'OFFER' })
        .expect(409);
      expect(blocked.body.message).toMatch(/capacity/i);

      const executive = await cookieFor(organizationExecutive);
      const demands = await request(server).get('/api/v1/recruitment/demands').set('Cookie', executive).expect(200);
      const entry = demands.body.find((item: { id: string }) => item.id === demand.id);
      expect(entry.capacity).toEqual({ approved: 1, reservedByOffers: 1, filled: 0, available: 0 });
      expect(JSON.stringify(demands.body)).not.toMatch(/candidate-\d+@gov\.test/);
      expect(entry.workforcePlan.id).toBe(plan.id);

      // Rejecting the outstanding offer releases the reservation.
      await request(server)
        .patch(`/api/v1/recruitment/applications/${first.id}/stage`)
        .set('Cookie', cookie)
        .send({ stage: 'REJECTED' })
        .expect(200);
      await request(server)
        .patch(`/api/v1/recruitment/applications/${second.id}/stage`)
        .set('Cookie', cookie)
        .send({ stage: 'OFFER' })
        .expect(200);
    });

    it('allows only as many concurrent offers as there are open seats', async () => {
      const { opening } = await openingFixture(1);
      const applications = await Promise.all([
        applicationFixture(opening.id, 'INTERVIEW'),
        applicationFixture(opening.id, 'INTERVIEW'),
        applicationFixture(opening.id, 'INTERVIEW'),
      ]);
      const cookie = await cookieFor(hr);
      const responses = await Promise.all(
        applications.map((application) =>
          request(server)
            .patch(`/api/v1/recruitment/applications/${application.id}/stage`)
            .set('Cookie', cookie)
            .send({ stage: 'OFFER' }),
        ),
      );
      expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
      expect(responses.filter((response) => response.status === 409)).toHaveLength(2);
      expect(await prisma.jobApplication.count({ where: { jobOpeningId: opening.id, stage: 'OFFER' } })).toBe(1);
    });

    it('refuses to reopen a filled opening or an opening whose demand is fulfilled', async () => {
      const { opening, demand } = await openingFixture(1);
      const application = await applicationFixture(opening.id);
      expect((await convert(application.id, 'REOPEN-1')).status).toBe(201);
      await request(server)
        .patch(`/api/v1/recruitment/jobs/${opening.id}`)
        .set('Cookie', await cookieFor(hr))
        .send({ status: 'OPEN' })
        .expect(409);
      expect(await prisma.jobOpening.findUniqueOrThrow({ where: { id: opening.id } })).toMatchObject({
        status: 'CLOSED',
      });
      expect(await prisma.recruitmentDemand.findUniqueOrThrow({ where: { id: demand.id } })).toMatchObject({
        status: 'FULFILLED',
      });
    });

    it('denies a Department Executive the demand of another department', async () => {
      const plan = await planFixture(hr, { status: 'APPROVED', departmentId: departmentBId });
      const demand = await prisma.recruitmentDemand.create({
        data: {
          organizationId,
          departmentId: departmentBId,
          workforcePlanId: plan.id,
          requiredHeadcount: 2,
          createdByUserId: hr.userId,
        },
      });
      const response = await request(server)
        .get('/api/v1/recruitment/demands')
        .set('Cookie', await cookieFor(departmentExecutive))
        .expect(200);
      expect(response.body.some((entry: { id: string }) => entry.id === demand.id)).toBe(false);
    });
  });

  describe('decision trace', () => {
    it('connects a plan to its demand, hires and measured outcome without candidate data', async () => {
      const { plan, opening } = await openingFixture(2);
      await prisma.workforcePlan.update({
        where: { id: plan.id },
        data: { decisionByUserId: organizationExecutive.userId, decisionAt: new Date(), decisionReason: 'Evidence ok' },
      });
      const offer = await applicationFixture(opening.id);
      const hired = await applicationFixture(opening.id);
      expect((await convert(hired.id, 'TRACE-1')).status).toBe(201);
      const trace = await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}/trace`)
        .set('Cookie', await cookieFor(departmentExecutive))
        .expect(200);
      expect(trace.body.hiring).toMatchObject({ plannedHires: 2, filled: 1, reservedByOffers: 1, unfilled: 1 });
      expect(trace.body.demand).toMatchObject({ requiredHeadcount: 2, status: 'OPEN' });
      expect(trace.body.decision).toMatchObject({ decidedBy: organizationExecutive.email, reason: 'Evidence ok' });
      expect(JSON.stringify(trace.body)).not.toMatch(/candidate-\d+@gov\.test/);
      expect(offer.id).toBeTruthy();
    });

    it('reports an unverifiable outcome rather than inventing one', async () => {
      const plan = await planFixture(hr, { status: 'APPROVED', departmentId: departmentBId });
      const trace = await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}/trace`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .expect(200);
      expect(trace.body.outcome).toMatchObject({ status: 'UNVERIFIED', actualHeadcount: null, remainingGap: null });
    });

    it('measures the target from effective-dated workforce facts', async () => {
      const department = await prisma.department.create({ data: { organizationId, code: 'T', name: 'Trace' } });
      const employees = await Promise.all(
        [1, 2, 3, 4].map((index) =>
          prisma.employee.create({
            data: {
              organizationId,
              employeeNumber: `TRACE-FACT-${index}`,
              firstName: 'Fact',
              lastName: `${index}`,
              workEmail: `fact-${index}@gov.test`,
              jobTitle: 'Analyst',
              departmentId: department.id,
              joinedAt: new Date('2025-01-01T00:00:00.000Z'),
            },
          }),
        ),
      );
      await prisma.employeeWorkforceFact.createMany({
        data: employees.map((employee) => ({
          organizationId,
          employeeId: employee.id,
          eventType: 'BASELINE' as const,
          status: 'ACTIVE' as const,
          active: true,
          departmentId: department.id,
          effectiveAt: new Date('2025-01-01T00:00:00.000Z'),
          source: 'E2E',
          sourceKey: `trace-baseline:${employee.id}`,
        })),
      });
      const cookie = await cookieFor(organizationExecutive);
      const reached = await planFixture(hr, { status: 'APPROVED', departmentId: department.id, gap: 1 }); // target 4
      const reachedTrace = await request(server)
        .get(`/api/v1/workforce-plans/${reached.id}/trace`)
        .set('Cookie', cookie)
        .expect(200);
      expect(reachedTrace.body.outcome).toMatchObject({ status: 'TARGET_MET', actualHeadcount: 4, remainingGap: 0 });
      const short = await planFixture(hr, { status: 'APPROVED', departmentId: department.id, gap: 3 }); // target 6
      await prisma.workforcePlan.update({
        where: { id: short.id },
        data: {
          planningPeriodStart: new Date('2025-06-01T00:00:00.000Z'),
          planningPeriodEnd: new Date('2025-12-31T00:00:00.000Z'),
        },
      });
      const shortTrace = await request(server)
        .get(`/api/v1/workforce-plans/${short.id}/trace`)
        .set('Cookie', cookie)
        .expect(200);
      expect(shortTrace.body.outcome).toMatchObject({
        status: 'GAP_REMAINING',
        actualHeadcount: 4,
        remainingGap: 2,
        reviewDue: true,
        measuredOn: '2025-12-31',
      });
    });

    it('denies the trace outside department scope', async () => {
      const plan = await planFixture(hr, { status: 'APPROVED', departmentId: departmentBId });
      await request(server)
        .get(`/api/v1/workforce-plans/${plan.id}/trace`)
        .set('Cookie', await cookieFor(departmentExecutive))
        .expect(404);
    });
  });

  describe('Executive privacy against the access matrix', () => {
    let employee: Principal;
    let leaveId: string;

    beforeAll(async () => {
      employee = await principal('staff@gov.test', departmentAId, []);
      const policy = await prisma.leavePolicy.create({
        data: { organizationId, code: 'ANNUAL', name: 'Annual', annualDays: 20 },
      });
      const leave = await prisma.leaveRequest.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          policyId: policy.id,
          startDate: new Date('2027-03-01T00:00:00.000Z'),
          endDate: new Date('2027-03-01T00:00:00.000Z'),
          days: 1,
          reason: 'Private medical appointment',
        },
      });
      leaveId = leave.id;
      await prisma.performanceReview.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          cycleName: 'Privacy cycle',
          dueDate: new Date('2027-03-01T00:00:00.000Z'),
          status: 'COMPLETE',
          rating: 2,
          managerSummary: 'Confidential manager summary',
        },
      });
      await prisma.performanceGoal.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          title: 'Confidential goal',
          description: 'Confidential goal description',
          targetDate: new Date('2027-03-01T00:00:00.000Z'),
        },
      });
      await prisma.employeeDocument.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          category: 'IDENTITY',
          title: 'Medical letter',
          fileName: 'medical-letter.pdf',
          storageKey: 'e2e/governance/medical-letter.pdf',
          contentType: 'application/pdf',
          sizeBytes: 8,
        },
      });
      await prisma.expenseClaim.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          category: 'Travel',
          amount: 100,
          incurredOn: new Date('2026-10-01T00:00:00.000Z'),
          description: 'Confidential expense',
        },
      });
      await prisma.lifecyclePlan.create({
        data: {
          organizationId,
          employeeId: employee.employeeId,
          type: 'OFFBOARDING',
          status: 'IN_PROGRESS',
          targetDate: new Date('2027-06-01T00:00:00.000Z'),
        },
      });
    });

    it.each([
      ['Department', () => departmentExecutive],
      ['Organization', () => organizationExecutive],
    ])('keeps individual records from a %s Executive', async (_label, subject) => {
      const cookie = await cookieFor(subject());
      const leak = (body: unknown) => JSON.stringify(body);
      const leave = await request(server).get('/api/v1/leave/requests').set('Cookie', cookie).expect(200);
      expect(leak(leave.body)).not.toContain('Private medical appointment');
      const reviews = await request(server).get('/api/v1/talent/reviews').set('Cookie', cookie).expect(200);
      expect(leak(reviews.body)).not.toContain('Confidential manager summary');
      const goals = await request(server).get('/api/v1/talent/goals').set('Cookie', cookie).expect(200);
      expect(leak(goals.body)).not.toContain('Confidential goal');
      const expenses = await request(server).get('/api/v1/hr-operations/expenses').set('Cookie', cookie).expect(200);
      expect(leak(expenses.body)).not.toContain('Confidential expense');
      const search = await request(server).get('/api/v1/search?q=medical').set('Cookie', cookie).expect(200);
      expect(leak(search.body)).not.toContain('medical-letter');
      await request(server).get('/api/v1/attendance/team').set('Cookie', cookie).expect(403);
      const plans = await request(server).get('/api/v1/lifecycle/plans').set('Cookie', cookie).expect(200);
      expect(plans.body).toEqual([]);
      const items = await request(server).get('/api/v1/dashboard/work-items').set('Cookie', cookie).expect(200);
      expect(leak(items.body)).not.toContain('Private medical appointment');
    });

    it('keeps an employee from seeing their own offboarding plan or tenant-wide counts', async () => {
      const cookie = await cookieFor(employee);
      const plans = await request(server).get('/api/v1/lifecycle/plans').set('Cookie', cookie).expect(200);
      expect(plans.body).toEqual([]);
      const summary = await request(server).get('/api/v1/dashboard').set('Cookie', cookie).expect(200);
      expect(summary.body.responsibility).toBeUndefined();
    });

    it('gives Executives payroll totals to approve, never individual pay', async () => {
      const run = await request(server)
        .post('/api/v1/payroll/runs')
        .set('Cookie', await cookieFor(hr))
        .send({
          periodStart: '2026-11-01',
          periodEnd: '2026-11-30',
          payDate: '2026-12-01',
          currency: 'INR',
          items: [{ employeeId: employee.employeeId, basePay: 50000 }],
        })
        .expect(201);
      const cookie = await cookieFor(organizationExecutive);
      const runs = await request(server).get('/api/v1/payroll/runs').set('Cookie', cookie).expect(200);
      const listed = runs.body.find((entry: { id: string }) => entry.id === run.body.id);
      expect(listed.items).toEqual([]);
      expect(listed.totals.net).toBeGreaterThan(0);
      expect(listed._count.items).toBe(1);
      await request(server).get(`/api/v1/payroll/runs/${run.body.id}`).set('Cookie', cookie).expect(403);
      const asHr = await request(server)
        .get(`/api/v1/payroll/runs/${run.body.id}`)
        .set('Cookie', await cookieFor(hr))
        .expect(200);
      expect(asHr.body.items).toHaveLength(1);
    });

    it('names who prepared and approved a run for HR and Executives, without exposing pay', async () => {
      const hrCookie = await cookieFor(hr);
      const run = await request(server)
        .post('/api/v1/payroll/runs')
        .set('Cookie', hrCookie)
        .send({
          periodStart: '2027-01-01',
          periodEnd: '2027-01-31',
          payDate: '2027-02-01',
          currency: 'INR',
          items: [{ employeeId: employee.employeeId, basePay: 40000 }],
        })
        .expect(201);
      const executiveCookie = await cookieFor(organizationExecutive);
      const find = async (cookie: string) =>
        (await request(server).get('/api/v1/payroll/runs').set('Cookie', cookie).expect(200)).body.find(
          (entry: { id: string }) => entry.id === run.body.id,
        );
      const asExecutive = await find(executiveCookie);
      expect(typeof asExecutive.preparedBy?.name).toBe('string');
      expect(asExecutive.preparedBy.name.length).toBeGreaterThan(0);
      expect(asExecutive.approvedBy).toBeNull();
      expect(asExecutive.items).toEqual([]);
      expect(JSON.stringify(asExecutive)).not.toContain('"basePay"');
      expect((await find(hrCookie)).preparedBy.name).toBe(asExecutive.preparedBy.name);
    });

    it('stops the person who prepared a payroll run approving it', async () => {
      const cookie = await cookieFor(dualRoleHrExecutive);
      const run = await request(server)
        .post('/api/v1/payroll/runs')
        .set('Cookie', cookie)
        .send({
          periodStart: '2026-10-01',
          periodEnd: '2026-10-31',
          payDate: '2026-11-01',
          currency: 'INR',
          items: [{ employeeId: employee.employeeId, basePay: 50000 }],
        })
        .expect(201);
      for (const status of ['VALIDATING', 'READY'])
        await request(server)
          .patch(`/api/v1/payroll/runs/${run.body.id}/status`)
          .set('Cookie', cookie)
          .send({ status })
          .expect(200);
      await request(server)
        .patch(`/api/v1/payroll/runs/${run.body.id}/status`)
        .set('Cookie', cookie)
        .send({ status: 'APPROVED' })
        .expect(403);
      await request(server)
        .patch(`/api/v1/payroll/runs/${run.body.id}/status`)
        .set('Cookie', await cookieFor(organizationExecutive))
        .send({ status: 'APPROVED' })
        .expect(200);
    });

    it('lets only one of several simultaneous requests advance a payroll run', async () => {
      const hrCookie = await cookieFor(hr);
      const run = await request(server)
        .post('/api/v1/payroll/runs')
        .set('Cookie', hrCookie)
        .send({
          periodStart: '2026-09-01',
          periodEnd: '2026-09-30',
          payDate: '2026-10-01',
          currency: 'INR',
          items: [{ employeeId: employee.employeeId, basePay: 50000 }],
        })
        .expect(201);
      const statusUrl = `/api/v1/payroll/runs/${run.body.id}/status`;

      const advance = (cookie: string, status: string) =>
        request(server).patch(statusUrl).set('Cookie', cookie).send({ status });
      const outcomes = async (cookie: string, status: string) =>
        (await Promise.all(Array.from({ length: 8 }, () => advance(cookie, status)))).map(
          (response) => response.status,
        );
      const expectOneWinner = (statuses: number[]) => {
        expect(statuses.filter((code) => code === 200)).toHaveLength(1);
        expect(statuses.filter((code) => code === 409)).toHaveLength(7);
      };

      expectOneWinner(await outcomes(hrCookie, 'VALIDATING'));
      await advance(hrCookie, 'READY').expect(200);

      expectOneWinner(await outcomes(await cookieFor(organizationExecutive), 'APPROVED'));
      const stored = await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.body.id } });
      expect(stored.status).toBe('APPROVED');
      const approvals = await prisma.auditLog.count({
        where: { organizationId, resourceType: 'PayrollRun', resourceId: run.body.id, action: 'PAYROLL_APPROVED' },
      });
      expect(approvals).toBe(1);
    });

    it('rejects an unbounded leave range before calculating it', async () => {
      const policy = await prisma.leavePolicy.findFirstOrThrow({ where: { organizationId, code: 'ANNUAL' } });
      await request(server)
        .post('/api/v1/leave/requests')
        .set('Cookie', await cookieFor(employee))
        .send({ policyId: policy.id, startDate: '2027-01-01', endDate: '2099-12-31', reason: 'Very long leave' })
        .expect(400);
    });

    it('keeps the personal workspace self-only for HR', async () => {
      const mine = await request(server)
        .get('/api/v1/hr-operations/expenses?scope=mine')
        .set('Cookie', await cookieFor(hr))
        .expect(200);
      expect(JSON.stringify(mine.body)).not.toContain('Confidential expense');
      const organization = await request(server)
        .get('/api/v1/hr-operations/expenses')
        .set('Cookie', await cookieFor(hr))
        .expect(200);
      expect(JSON.stringify(organization.body)).toContain('Confidential expense');
    });

    it('lets HR still decide another employee and refuses their own request while another HR exists', async () => {
      // A year nothing else in this file touches. The current year already has balances.
      const leaveYear = new Date().getUTCFullYear() + 1;
      const policy = await prisma.leavePolicy.findFirstOrThrow({ where: { organizationId, code: 'ANNUAL' } });
      await prisma.leaveBalance.createMany({
        data: [employee, hr].map((subject) => ({
          organizationId,
          employeeId: subject.employeeId,
          policyId: policy.id,
          year: leaveYear,
          entitled: 20,
          pending: 1,
        })),
      });
      const own = await prisma.leaveRequest.create({
        data: {
          organizationId,
          employeeId: hr.employeeId,
          policyId: policy.id,
          startDate: new Date(`${leaveYear}-03-01T00:00:00.000Z`),
          endDate: new Date(`${leaveYear}-03-01T00:00:00.000Z`),
          days: 1,
          reason: 'HR own leave',
        },
      });
      const cookie = await cookieFor(hr);
      await request(server)
        .patch(`/api/v1/leave/requests/${own.id}/decision`)
        .set('Cookie', cookie)
        .send({ decision: 'APPROVED', note: 'Approving myself' })
        .expect(403);
      await request(server)
        .patch(`/api/v1/leave/requests/${own.id}/decision`)
        .set('Cookie', await cookieFor(dualRoleHrExecutive))
        .send({ decision: 'APPROVED', note: 'Independent HR' })
        .expect(200);
      await request(server)
        .patch(`/api/v1/leave/requests/${leaveId}/decision`)
        .set('Cookie', cookie)
        .send({ decision: 'APPROVED', note: 'Approved' })
        .expect(200);
    });
  });
});

describe('HR continuity and workforce history honesty (API + PostgreSQL)', () => {
  const password = 'Continuity-E2E-Password-2026!';
  const slug = 'continuity-org';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let organizationId: string;
  let departmentId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_COOKIE_NAME = 'citisphere_e2e_session';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();
    const organization = await prisma.organization.create({ data: { name: 'Continuity Org', slug } });
    organizationId = organization.id;
    departmentId = (await prisma.department.create({ data: { organizationId, code: 'A', name: 'A' } })).id;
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

  async function hrUser(email: string, status: 'ACTIVE' | 'INVITED' = 'ACTIVE') {
    const user = await prisma.user.create({
      data: {
        organizationId,
        email,
        passwordHash: await hash(password),
        status,
        employee: {
          create: {
            organizationId,
            employeeNumber: email,
            firstName: 'HR',
            lastName: email,
            workEmail: email,
            jobTitle: 'HR',
            departmentId,
            joinedAt: new Date('2025-01-01T00:00:00.000Z'),
          },
        },
        assignments: {
          create: [
            { organizationId, role: 'EMPLOYEE', scope: 'SELF' },
            { organizationId, role: 'HR', scope: 'ORGANIZATION' },
          ],
        },
      },
      include: { employee: true },
    });
    return { userId: user.id, employeeId: user.employee!.id, email };
  }

  async function cookieFor(email: string) {
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: slug, email, password })
      .expect(201);
    return (response.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  }

  it('protects the last activated HR, ignoring invitees who have never signed in', async () => {
    const solo = await hrUser('solo@continuity.test');
    await hrUser('invited@continuity.test', 'INVITED');
    const cookie = await cookieFor(solo.email);
    await request(server)
      .patch(`/api/v1/people/${solo.employeeId}`)
      .set('Cookie', cookie)
      .send({ status: 'OFFBOARDED', reason: 'Leaving', effectiveAt: '2026-10-01' })
      .expect(409);
    expect(await prisma.employee.findUniqueOrThrow({ where: { id: solo.employeeId } })).toMatchObject({
      status: 'ACTIVE',
    });
  });

  it('rejects a change dated before an already-recorded workforce fact', async () => {
    const hrPerson = await prisma.employee.findFirstOrThrow({ where: { workEmail: 'solo@continuity.test' } });
    const target = await prisma.employee.create({
      data: {
        organizationId,
        employeeNumber: 'BACKDATE-1',
        firstName: 'Back',
        lastName: 'Date',
        workEmail: 'backdate@continuity.test',
        jobTitle: 'Analyst',
        departmentId,
        joinedAt: new Date('2025-01-01T00:00:00.000Z'),
      },
    });
    await prisma.employeeWorkforceFact.create({
      data: {
        organizationId,
        employeeId: target.id,
        eventType: 'ASSIGNMENT_CHANGE',
        status: 'ACTIVE',
        active: true,
        departmentId,
        effectiveAt: new Date('2026-10-20T00:00:00.000Z'),
        source: 'E2E',
        sourceKey: 'e2e:backdate-move',
      },
    });
    const cookie = await cookieFor(hrPerson.workEmail);
    const rejected = await request(server)
      .patch(`/api/v1/people/${target.id}`)
      .set('Cookie', cookie)
      .send({ status: 'OFFBOARDED', reason: 'Backdated exit', effectiveAt: '2026-10-15' })
      .expect(400);
    expect(rejected.body.message).toMatch(/latest recorded workforce change/);
    expect(await prisma.employee.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ status: 'ACTIVE' });
    await request(server)
      .patch(`/api/v1/people/${target.id}`)
      .set('Cookie', cookie)
      .send({ status: 'OFFBOARDED', reason: 'Exit in order', effectiveAt: '2026-10-25' })
      .expect(200);
  });

  it('reports a range before recorded history as uncovered rather than as zero headcount', async () => {
    const cookie = await cookieFor('solo@continuity.test');
    const response = await request(server)
      .get('/api/v1/insights/history/headcount?from=2024-06-01&to=2024-06-30')
      .set('Cookie', cookie)
      .expect(200);
    expect(response.body.range.complete).toBe(false);
    expect(response.body.points).toEqual([]);
  });

  it('refuses to issue a fresh code once the guess budget is spent', async () => {
    const person = await hrUser('otp@continuity.test');
    await prisma.user.update({ where: { id: person.userId }, data: { mfaEnabled: true } });
    await prisma.otpChallenge.create({
      data: {
        organizationId,
        userId: person.userId,
        purpose: 'LOGIN_VERIFICATION',
        challengeTokenHash: 'spent-budget',
        codeHash: 'spent-budget',
        expiresAt: new Date(Date.now() + 600_000),
        maxAttempts: 15,
        attempts: 15,
        lastSentAt: new Date(Date.now() - 300_000),
        usedAt: new Date(),
      },
    });
    await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: slug, email: person.email, password })
      .expect(429);
  });
});
