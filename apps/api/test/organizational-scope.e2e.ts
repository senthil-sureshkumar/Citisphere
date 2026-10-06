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

type Principal = {
  userId: string;
  email: string;
  organizationSlug: string;
  employeeId: string;
};

describe('tenant and organizational scope isolation (API + PostgreSQL)', () => {
  const password = 'Scope-E2E-Password-2026!';
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let org1Id: string;
  let org2Id: string;
  let departmentAId: string;
  let departmentBId: string;
  let employee: Principal;
  let departmentExecutive: Principal;
  let organizationExecutive: Principal;
  let hr: Principal;
  let departmentBEmployeeId: string;
  let foreignEmployeeId: string;
  let ownPulseId: string;
  let foreignPulseId: string;
  let departmentBScenarioId: string;
  let foreignScenarioId: string;
  let departmentBPlanId: string;
  let foreignPlanId: string;
  let approvedDepartmentAPlanId: string;
  let departmentHiringGapInsightId: string;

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
    await seed();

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

  async function createPrincipal(input: {
    organizationId: string;
    organizationSlug: string;
    departmentId: string;
    email: string;
    employeeNumber: string;
    role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE';
    scope: 'SELF' | 'DEPARTMENT' | 'ORGANIZATION';
  }): Promise<Principal> {
    const user = await prisma.user.create({
      data: {
        organizationId: input.organizationId,
        email: input.email,
        passwordHash: await hash(password),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId: input.organizationId,
            employeeNumber: input.employeeNumber,
            firstName: input.role,
            lastName: input.employeeNumber,
            workEmail: input.email,
            jobTitle: input.role,
            departmentId: input.departmentId,
            joinedAt: new Date('2025-01-01T00:00:00.000Z'),
          },
        },
        assignments: {
          create: {
            organizationId: input.organizationId,
            role: input.role,
            scope: input.scope,
            departmentId: input.scope === 'DEPARTMENT' ? input.departmentId : null,
          },
        },
      },
      include: { employee: true },
    });
    return { userId: user.id, email: input.email, organizationSlug: input.organizationSlug, employeeId: user.employee!.id };
  }

  async function seed() {
    const [org1, org2] = await Promise.all([
      prisma.organization.create({ data: { name: 'Scope One', slug: 'scope-one' } }),
      prisma.organization.create({ data: { name: 'Scope Two', slug: 'scope-two' } }),
    ]);
    org1Id = org1.id;
    org2Id = org2.id;
    const [departmentA, departmentB, departmentC, departmentD] = await Promise.all([
      prisma.department.create({ data: { organizationId: org1.id, code: 'A', name: 'Department A' } }),
      prisma.department.create({ data: { organizationId: org1.id, code: 'B', name: 'Department B' } }),
      prisma.department.create({ data: { organizationId: org2.id, code: 'C', name: 'Department C' } }),
      prisma.department.create({ data: { organizationId: org2.id, code: 'D', name: 'Department D' } }),
    ]);
    departmentAId = departmentA.id;
    departmentBId = departmentB.id;

    [employee, departmentExecutive, organizationExecutive, hr] = await Promise.all([
      createPrincipal({
        organizationId: org1.id,
        organizationSlug: org1.slug,
        departmentId: departmentA.id,
        email: 'employee@scope-one.test',
        employeeNumber: 'ONE-EMP',
        role: 'EMPLOYEE',
        scope: 'SELF',
      }),
      createPrincipal({
        organizationId: org1.id,
        organizationSlug: org1.slug,
        departmentId: departmentA.id,
        email: 'department-executive@scope-one.test',
        employeeNumber: 'ONE-DEPT-EXEC',
        role: 'EXECUTIVE',
        scope: 'DEPARTMENT',
      }),
      createPrincipal({
        organizationId: org1.id,
        organizationSlug: org1.slug,
        departmentId: departmentB.id,
        email: 'organization-executive@scope-one.test',
        employeeNumber: 'ONE-ORG-EXEC',
        role: 'EXECUTIVE',
        scope: 'ORGANIZATION',
      }),
      createPrincipal({
        organizationId: org1.id,
        organizationSlug: org1.slug,
        departmentId: departmentB.id,
        email: 'hr@scope-one.test',
        employeeNumber: 'ONE-HR',
        role: 'HR',
        scope: 'ORGANIZATION',
      }),
    ]);

    const [departmentBEmployee, foreignEmployee] = await Promise.all([
      prisma.employee.create({
        data: {
          organizationId: org1.id,
          employeeNumber: 'ONE-B-TARGET',
          firstName: 'Department',
          lastName: 'B Target',
          workEmail: 'target-b@scope-one.test',
          jobTitle: 'Analyst',
          departmentId: departmentB.id,
          joinedAt: new Date('2025-01-01T00:00:00.000Z'),
        },
      }),
      prisma.employee.create({
        data: {
          organizationId: org2.id,
          employeeNumber: 'TWO-TARGET',
          firstName: 'Foreign',
          lastName: 'Target',
          workEmail: 'target@scope-two.test',
          jobTitle: 'Analyst',
          departmentId: departmentC.id,
          joinedAt: new Date('2025-01-01T00:00:00.000Z'),
        },
      }),
    ]);
    departmentBEmployeeId = departmentBEmployee.id;
    foreignEmployeeId = foreignEmployee.id;

    await prisma.employeeWorkforceFact.createMany({
      data: [
        {
          organizationId: org1.id,
          employeeId: employee.employeeId,
          eventType: 'EMPLOYMENT_START',
          status: 'ACTIVE',
          active: true,
          departmentId: departmentB.id,
          departmentName: departmentB.name,
          effectiveAt: new Date('2026-09-01T00:00:00.000Z'),
          source: 'E2E_FIXTURE',
          sourceKey: 'e2e:employee:start',
        },
        ...[
          [departmentExecutive.employeeId, departmentA.id, departmentA.name, 'department-executive'],
          [organizationExecutive.employeeId, departmentB.id, departmentB.name, 'organization-executive'],
          [hr.employeeId, departmentB.id, departmentB.name, 'hr'],
          [departmentBEmployee.id, departmentB.id, departmentB.name, 'department-b-target'],
        ].map(([employeeId, scopedDepartmentId, departmentName, key]) => ({
          organizationId: org1.id,
          employeeId: employeeId!,
          eventType: 'EMPLOYMENT_START' as const,
          status: 'ACTIVE' as const,
          active: true,
          departmentId: scopedDepartmentId!,
          departmentName: departmentName!,
          effectiveAt: new Date('2026-09-01T00:00:00.000Z'),
          source: 'E2E_FIXTURE',
          sourceKey: `e2e:${key}:start`,
        })),
        {
          organizationId: org2.id,
          employeeId: foreignEmployee.id,
          eventType: 'EMPLOYMENT_START',
          status: 'ACTIVE',
          active: true,
          departmentId: departmentC.id,
          departmentName: departmentC.name,
          effectiveAt: new Date('2026-09-01T00:00:00.000Z'),
          source: 'E2E_FIXTURE',
          sourceKey: 'e2e:foreign:start',
        },
        {
          organizationId: org1.id,
          employeeId: employee.employeeId,
          eventType: 'ASSIGNMENT_CHANGE',
          status: 'ACTIVE',
          active: true,
          departmentId: departmentA.id,
          departmentName: departmentA.name,
          previousStatus: 'ACTIVE',
          previousDepartmentId: departmentB.id,
          previousDepartmentName: departmentB.name,
          effectiveAt: new Date('2026-10-01T00:00:00.000Z'),
          source: 'E2E_FIXTURE',
          sourceKey: 'e2e:employee:movement',
        },
        {
          organizationId: org1.id,
          employeeId: departmentBEmployee.id,
          eventType: 'EMPLOYMENT_END',
          status: 'OFFBOARDED',
          active: false,
          departmentId: departmentB.id,
          departmentName: departmentB.name,
          previousStatus: 'ACTIVE',
          previousDepartmentId: departmentB.id,
          previousDepartmentName: departmentB.name,
          effectiveAt: new Date('2026-10-02T00:00:00.000Z'),
          source: 'E2E_FIXTURE',
          sourceKey: 'e2e:department-b-target:exit',
        },
      ],
    });

    await prisma.attendanceEntry.createMany({
      data: [
        {
          organizationId: org1.id,
          employeeId: employee.employeeId,
          workDate: new Date('2026-10-01T00:00:00.000Z'),
          checkInAt: new Date('2026-10-01T09:00:00.000Z'),
          checkOutAt: new Date('2026-10-01T17:00:00.000Z'),
          status: 'COMPLETED',
        },
        {
          organizationId: org1.id,
          employeeId: departmentBEmployee.id,
          workDate: new Date('2026-10-01T00:00:00.000Z'),
          checkInAt: new Date('2026-10-01T09:00:00.000Z'),
          status: 'CHECKED_IN',
        },
        {
          organizationId: org2.id,
          employeeId: foreignEmployee.id,
          workDate: new Date('2026-10-01T00:00:00.000Z'),
          checkInAt: new Date('2026-10-01T09:00:00.000Z'),
          checkOutAt: new Date('2026-10-01T17:00:00.000Z'),
          status: 'COMPLETED',
        },
      ],
    });
    await prisma.performanceReview.createMany({
      data: [
        {
          organizationId: org1.id,
          employeeId: employee.employeeId,
          cycleName: 'E2E department A',
          status: 'COMPLETE',
          rating: 5,
          dueDate: new Date('2026-09-30T00:00:00.000Z'),
          completedAt: new Date('2026-10-01T00:00:00.000Z'),
        },
        {
          organizationId: org1.id,
          employeeId: departmentBEmployee.id,
          cycleName: 'E2E department B',
          status: 'COMPLETE',
          rating: 1,
          dueDate: new Date('2026-09-30T00:00:00.000Z'),
          completedAt: new Date('2026-10-01T00:00:00.000Z'),
        },
        {
          organizationId: org2.id,
          employeeId: foreignEmployee.id,
          cycleName: 'E2E foreign',
          status: 'COMPLETE',
          rating: 2,
          dueDate: new Date('2026-09-30T00:00:00.000Z'),
          completedAt: new Date('2026-10-01T00:00:00.000Z'),
        },
      ],
    });

    const now = Date.now();
    const [ownPulse, foreignPulse] = await Promise.all([
      prisma.engagementPulse.create({
        data: {
          organizationId: org1.id,
          title: 'Organization one pulse',
          question: 'How are you?',
          status: 'OPEN',
          minimumResponses: 5,
          opensAt: new Date(now - 86_400_000),
          closesAt: new Date(now + 86_400_000),
          createdByUserId: hr.email,
        },
      }),
      prisma.engagementPulse.create({
        data: {
          organizationId: org2.id,
          title: 'Organization two pulse',
          question: 'How are you?',
          status: 'OPEN',
          minimumResponses: 1,
          opensAt: new Date(now - 86_400_000),
          closesAt: new Date(now + 86_400_000),
          createdByUserId: 'foreign-user',
        },
      }),
    ]);
    ownPulseId = ownPulse.id;
    foreignPulseId = foreignPulse.id;
    await prisma.engagementResponse.createMany({
      data: [
        ...Array.from({ length: 5 }, (_, index) => ({
          organizationId: org1.id,
          pulseId: ownPulse.id,
          departmentId: departmentA.id,
          respondentHash: `department-a-${index}`,
          score: 5,
          comment: `department-a-comment-${index}`,
        })),
        ...Array.from({ length: 5 }, (_, index) => ({
          organizationId: org1.id,
          pulseId: ownPulse.id,
          departmentId: departmentB.id,
          respondentHash: `department-b-${index}`,
          score: 1,
          comment: `department-b-comment-${index}`,
        })),
        {
          organizationId: org2.id,
          pulseId: foreignPulse.id,
          departmentId: departmentD.id,
          respondentHash: 'foreign-response',
          score: 2,
          comment: 'foreign-comment',
        },
      ],
    });
    await prisma.auditLog.createMany({
      data: [
        { organizationId: org1.id, action: 'ORG_ONE_ONLY', resourceType: 'E2E' },
        { organizationId: org2.id, action: 'ORG_TWO_SECRET', resourceType: 'E2E' },
      ],
    });
    await prisma.jobOpening.createMany({
      data: [
        {
          organizationId: org1.id,
          departmentId: departmentA.id,
          title: 'Department A uncovered role',
          description: 'Scoped explainable-insight fixture',
          location: 'Remote',
          employmentType: 'PERMANENT',
          status: 'OPEN',
          createdByUserId: 'e2e-fixture',
        },
        {
          organizationId: org2.id,
          departmentId: departmentC.id,
          title: 'Foreign uncovered role',
          description: 'Must never appear in organization one insights',
          location: 'Remote',
          employmentType: 'PERMANENT',
          status: 'OPEN',
          createdByUserId: 'e2e-fixture',
        },
      ],
    });
    await prisma.workforceInsight.createMany({
      data: [
        {
          organizationId: org1.id,
          departmentId: departmentB.id,
          type: 'HEADCOUNT_DECLINE',
          severity: 'MEDIUM',
          status: 'OPEN',
          explanation: 'Department B isolation sentinel.',
          evidence: { rule: 'E2E scope sentinel', window: {}, metrics: {}, references: [] },
          fingerprint: `${org1.id}:${departmentB.id}:e2e-sentinel`,
        },
        {
          organizationId: org2.id,
          departmentId: departmentC.id,
          type: 'HEADCOUNT_DECLINE',
          severity: 'MEDIUM',
          status: 'OPEN',
          explanation: 'Organization two isolation sentinel.',
          evidence: { rule: 'E2E tenant sentinel', window: {}, metrics: {}, references: [] },
          fingerprint: `${org2.id}:${departmentC.id}:e2e-sentinel`,
        },
      ],
    });
    const foreignScenarioUser = await prisma.user.create({
      data: {
        organizationId: org2.id,
        email: 'scenario-owner@scope-two.test',
        passwordHash: await hash(password),
        status: 'ACTIVE',
      },
    });
    const [departmentBScenario, foreignScenario] = await Promise.all([
      prisma.workforceScenario.create({
        data: {
          organizationId: org1.id,
          departmentId: departmentB.id,
          groupId: 'e2e-department-b-scenario',
          name: 'Department B private scenario',
          baselineFrom: new Date('2026-10-01T00:00:00.000Z'),
          baselineTo: new Date('2026-10-01T00:00:00.000Z'),
          assumptions: { addEmployees: 1 },
          baselineSnapshot: { headcount: 1 },
          result: { scenarioHeadcount: 2 },
          createdByUserId: hr.userId,
        },
      }),
      prisma.workforceScenario.create({
        data: {
          organizationId: org2.id,
          departmentId: departmentC.id,
          groupId: 'e2e-foreign-scenario',
          name: 'Organization two private scenario',
          baselineFrom: new Date('2026-10-01T00:00:00.000Z'),
          baselineTo: new Date('2026-10-01T00:00:00.000Z'),
          assumptions: { addEmployees: 1 },
          baselineSnapshot: { headcount: 1 },
          result: { scenarioHeadcount: 2 },
          createdByUserId: foreignScenarioUser.id,
        },
      }),
    ]);
    departmentBScenarioId = departmentBScenario.id;
    foreignScenarioId = foreignScenario.id;
    const [departmentBPlan, foreignPlan] = await Promise.all([
      prisma.workforcePlan.create({
        data: {
          organizationId: org1.id,
          departmentId: departmentB.id,
          name: 'Department B private plan',
          planningPeriodStart: new Date('2026-10-01T00:00:00.000Z'),
          planningPeriodEnd: new Date('2027-03-31T00:00:00.000Z'),
          baselineDate: new Date('2026-10-01T00:00:00.000Z'),
          currentHeadcount: 3,
          targetHeadcount: 4,
          requiredChange: 1,
          workforceGap: 1,
          baselineSnapshot: { source: 'E2E_SENTINEL' },
          departmentAllocation: { departmentId: departmentB.id, currentHeadcount: 3, targetHeadcount: 4, gap: 1 },
          ownerUserId: hr.userId,
          createdByUserId: hr.userId,
        },
      }),
      prisma.workforcePlan.create({
        data: {
          organizationId: org2.id,
          departmentId: departmentC.id,
          name: 'Organization two private plan',
          planningPeriodStart: new Date('2026-10-01T00:00:00.000Z'),
          planningPeriodEnd: new Date('2027-03-31T00:00:00.000Z'),
          baselineDate: new Date('2026-10-01T00:00:00.000Z'),
          currentHeadcount: 1,
          targetHeadcount: 2,
          requiredChange: 1,
          workforceGap: 1,
          baselineSnapshot: { source: 'E2E_SENTINEL' },
          departmentAllocation: { departmentId: departmentC.id, currentHeadcount: 1, targetHeadcount: 2, gap: 1 },
          ownerUserId: foreignScenarioUser.id,
          createdByUserId: foreignScenarioUser.id,
        },
      }),
    ]);
    departmentBPlanId = departmentBPlan.id;
    foreignPlanId = foreignPlan.id;
  }

  async function login(principal: Principal) {
    const response = await request(server).post('/api/v1/auth/login').send({
      organizationSlug: principal.organizationSlug,
      email: principal.email,
      password,
    });
    expect(response.status).toBe(201);
    const setCookie = response.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie?.[0]).toBeDefined();
    return setCookie![0]!.split(';', 1)[0]!;
  }

  it('limits Employee + SELF to the authenticated employee despite manipulated IDs and query parameters', async () => {
    const cookie = await login(employee);
    const list = await request(server)
      .get(`/api/v1/people?organizationId=${org2Id}&departmentId=${departmentBId}`)
      .set('Cookie', cookie);
    expect(list.status).toBe(200);
    expect(list.body.map((entry: { id: string }) => entry.id)).toEqual([employee.employeeId]);

    await request(server).get(`/api/v1/people/${employee.employeeId}`).set('Cookie', cookie).expect(200);
    await request(server).get(`/api/v1/people/${departmentBEmployeeId}`).set('Cookie', cookie).expect(404);
    await request(server).get(`/api/v1/people/${foreignEmployeeId}`).set('Cookie', cookie).expect(404);
    const departments = await request(server).get('/api/v1/organization/departments').set('Cookie', cookie).expect(200);
    expect(departments.body).toEqual([
      expect.objectContaining({
        id: departmentAId,
        name: 'Department A',
        _count: expect.objectContaining({ employees: 1 }),
      }),
    ]);
    await request(server).get(`/api/v1/insights/summary`).set('Cookie', cookie).expect(403);
    await request(server).get(`/api/v1/insights/workforce`).set('Cookie', cookie).expect(403);
    await request(server).get('/api/v1/insights/history/headcount').set('Cookie', cookie).expect(403);
    await request(server).get('/api/v1/insights/explainable').set('Cookie', cookie).expect(403);
    await request(server).get('/api/v1/scenarios').set('Cookie', cookie).expect(403);
    await request(server).get('/api/v1/workforce-plans').set('Cookie', cookie).expect(403);
    await request(server).get('/api/v1/recruitment/demands').set('Cookie', cookie).expect(403);
    await request(server)
      .post('/api/v1/scenarios')
      .set('Cookie', cookie)
      .send({
        name: 'Employee bypass',
        baselineFrom: '2026-10-01',
        baselineTo: '2026-10-01',
        assumptions: { addEmployees: 1 },
      })
      .expect(403);
    await request(server)
      .post('/api/v1/workforce-plans')
      .set('Cookie', cookie)
      .send({
        name: 'Employee plan bypass',
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
        baselineDate: '2026-10-01',
        targetHeadcount: 10,
      })
      .expect(403);
  });

  it('limits Executive + DEPARTMENT to its assigned department and preserves scoped engagement and insights', async () => {
    const cookie = await login(departmentExecutive);
    const list = await request(server)
      .get(`/api/v1/people?departmentId=${departmentBId}&organizationId=${org2Id}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(list.body.length).toBeGreaterThan(0);
    expect(
      list.body.every((entry: { department: { id: string } | null }) => entry.department?.id === departmentAId),
    ).toBe(true);
    await request(server).get(`/api/v1/people/${departmentBEmployeeId}`).set('Cookie', cookie).expect(404);
    await request(server).get(`/api/v1/people/${foreignEmployeeId}`).set('Cookie', cookie).expect(404);
    const departments = await request(server).get('/api/v1/organization/departments').set('Cookie', cookie).expect(200);
    expect(departments.body).toEqual([
      expect.objectContaining({
        id: departmentAId,
        name: 'Department A',
        _count: expect.objectContaining({ employees: 2 }),
      }),
    ]);

    const engagement = await request(server)
      .get(`/api/v1/engagement/pulses/${ownPulseId}/analytics?departmentId=${departmentBId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(engagement.body).toMatchObject({ responseCount: 5, average: 5, available: true });
    expect(engagement.body.comments).toHaveLength(5);
    expect(engagement.body.comments.every((comment: string) => comment.startsWith('department-a-comment-'))).toBe(true);
    await request(server)
      .get(`/api/v1/engagement/pulses/${foreignPulseId}/analytics`)
      .set('Cookie', cookie)
      .expect(404);

    await request(server)
      .get(`/api/v1/insights/summary?organizationId=${org2Id}&departmentId=${departmentBId}`)
      .set('Cookie', cookie)
      .expect(400);
    const insights = await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200);
    expect(insights.body.scope).toBe('Department A');
    expect(insights.body.departments).toEqual([{ id: departmentAId, name: 'Department A', count: expect.any(Number) }]);
    expect(insights.body.audit).toEqual([]);

    await request(server)
      .get(`/api/v1/insights/workforce?from=2026-09-01&to=2026-10-31&organizationId=${org2Id}`)
      .set('Cookie', cookie)
      .expect(400);
    const workforce = await request(server)
      .get('/api/v1/insights/workforce?from=2026-09-01&to=2026-10-31')
      .set('Cookie', cookie)
      .expect(200);
    expect(workforce.body.metrics).toMatchObject({ headcount: 2, active: 2, attendanceRecordsInRange: 1 });
    expect(workforce.body.trends.attendance).toEqual([{ date: '2026-10-01', records: 1, completed: 1 }]);
    expect(workforce.body.trends.performance).toEqual([
      { date: '2026-10-01', completedReviews: 1, ratedReviews: 1, averageRating: 5 },
    ]);
    expect(workforce.body.trends.engagement[0]).toMatchObject({ responseCount: 5, averageScore: 5 });

    const headcount = await request(server)
      .get('/api/v1/insights/history/headcount?from=2026-09-30&to=2026-10-02')
      .set('Cookie', cookie)
      .expect(200);
    expect(headcount.body.points).toEqual([
      { date: '2026-09-30', headcount: 1, inactive: 0 },
      { date: '2026-10-01', headcount: 2, inactive: 0 },
      { date: '2026-10-02', headcount: 2, inactive: 0 },
    ]);
    const movements = await request(server)
      .get('/api/v1/insights/history/movements?from=2026-09-30&to=2026-10-02')
      .set('Cookie', cookie)
      .expect(200);
    expect(movements.body.points).toEqual([
      { date: '2026-10-01', departmentMoves: 1, teamMoves: 0, inbound: 1, outbound: 0 },
    ]);

    const explainable = await request(server)
      .get(`/api/v1/insights/explainable?organizationId=${org2Id}&departmentId=${departmentBId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(explainable.body.scope).toBe('DEPARTMENT');
    expect(explainable.body.insights).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          organizationId: org1Id,
          departmentId: departmentAId,
          type: 'HIRING_GAP',
          explanation: expect.stringContaining('no active candidates'),
          evidence: expect.objectContaining({
            rule: expect.any(String),
            references: expect.arrayContaining([expect.objectContaining({ type: 'JobOpening' })]),
          }),
        }),
      ]),
    );
    departmentHiringGapInsightId = (
      explainable.body.insights.find((insight: { type: string }) => insight.type === 'HIRING_GAP') as { id: string }
    ).id;
    expect(
      explainable.body.insights.every(
        (insight: { organizationId: string; departmentId: string }) =>
          insight.organizationId === org1Id && insight.departmentId === departmentAId,
      ),
    ).toBe(true);
    expect(
      explainable.body.insights.some((insight: { explanation: string }) =>
        insight.explanation.includes('Department B isolation sentinel'),
      ),
    ).toBe(false);

    await request(server).get(`/api/v1/scenarios/${departmentBScenarioId}`).set('Cookie', cookie).expect(404);
    await request(server).get(`/api/v1/scenarios/${foreignScenarioId}`).set('Cookie', cookie).expect(404);
    await request(server)
      .post('/api/v1/scenarios')
      .set('Cookie', cookie)
      .send({
        name: 'Cross-department attempt',
        departmentId: departmentBId,
        baselineFrom: '2026-10-01',
        baselineTo: '2026-10-01',
        assumptions: { addEmployees: 1 },
      })
      .expect(404);
    const scenario = await request(server)
      .post('/api/v1/scenarios')
      .set('Cookie', cookie)
      .send({
        name: 'Department A capacity option',
        description: 'E2E governed department scenario',
        baselineFrom: '2026-10-01',
        baselineTo: '2026-10-01',
        assumptions: {
          addEmployees: 2,
          removeEmployees: 0,
          departmentHeadcountTarget: 5,
          hiringTargetAdjustment: 1,
        },
      })
      .expect(201);
    expect(scenario.body).toMatchObject({
      organizationId: org1Id,
      departmentId: departmentAId,
      version: 1,
      status: 'DRAFT',
      result: {
        baselineHeadcount: 2,
        scenarioHeadcount: 4,
        workforceTarget: 5,
        baselineWorkforceGap: 3,
        workforceGap: 1,
        baselineHiringTarget: 1,
        scenarioHiringTarget: 2,
      },
    });
    const updatedScenario = await request(server)
      .patch(`/api/v1/scenarios/${scenario.body.id}`)
      .set('Cookie', cookie)
      .send({ assumptions: { addEmployees: 3 }, status: 'READY' })
      .expect(200);
    expect(updatedScenario.body).toMatchObject({ version: 2, status: 'READY' });
    const comparison = await request(server)
      .get(`/api/v1/scenarios/${updatedScenario.body.id}/compare`)
      .set('Cookie', cookie)
      .expect(200);
    expect(comparison.body).toMatchObject({
      scenario: { id: updatedScenario.body.id, version: 2 },
      against: { id: scenario.body.id, version: 1 },
      difference: { headcount: 1 },
    });
    const departmentScenarios = await request(server).get('/api/v1/scenarios').set('Cookie', cookie).expect(200);
    expect(
      departmentScenarios.body.every(
        (entry: { organizationId: string; departmentId: string }) =>
          entry.organizationId === org1Id && entry.departmentId === departmentAId,
      ),
    ).toBe(true);

    await request(server).get(`/api/v1/workforce-plans/${departmentBPlanId}`).set('Cookie', cookie).expect(404);
    await request(server).get(`/api/v1/workforce-plans/${foreignPlanId}`).set('Cookie', cookie).expect(404);
    await request(server)
      .post('/api/v1/workforce-plans')
      .set('Cookie', cookie)
      .send({
        name: 'Cross-department plan attempt',
        departmentId: departmentBId,
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
        baselineDate: '2026-10-01',
        targetHeadcount: 5,
      })
      .expect(404);
    const plan = await request(server)
      .post('/api/v1/workforce-plans')
      .set('Cookie', cookie)
      .send({
        name: 'Department A workforce plan',
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
        baselineDate: '2026-10-01',
        targetHeadcount: 5,
      })
      .expect(201);
    expect(plan.body).toMatchObject({
      organizationId: org1Id,
      departmentId: departmentAId,
      currentHeadcount: 2,
      targetHeadcount: 5,
      requiredChange: 3,
      workforceGap: 3,
      status: 'DRAFT',
      approvalState: 'NOT_SUBMITTED',
      teamAllocation: null,
    });
    const updatedPlan = await request(server)
      .patch(`/api/v1/workforce-plans/${plan.body.id}`)
      .set('Cookie', cookie)
      .send({ targetHeadcount: 6 })
      .expect(200);
    expect(updatedPlan.body).toMatchObject({ targetHeadcount: 6, requiredChange: 4, workforceGap: 4 });
    await request(server).post(`/api/v1/workforce-plans/${plan.body.id}/submit`).set('Cookie', cookie).send({}).expect(201);
    const rejectedPlan = await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/reject`)
      .set('Cookie', cookie)
      .send({ reason: 'Revise the target before approval' })
      .expect(201);
    expect(rejectedPlan.body).toMatchObject({ status: 'REJECTED', approvalState: 'REJECTED' });
    await request(server)
      .patch(`/api/v1/workforce-plans/${plan.body.id}`)
      .set('Cookie', cookie)
      .send({ targetHeadcount: 5 })
      .expect(200);
    await request(server).post(`/api/v1/workforce-plans/${plan.body.id}/submit`).set('Cookie', cookie).send({}).expect(201);
    const approvedPlan = await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/approve`)
      .set('Cookie', cookie)
      .send({ reason: 'Validated against the department baseline' })
      .expect(201);
    expect(approvedPlan.body).toMatchObject({ status: 'APPROVED', approvalState: 'APPROVED' });
    const scenarioPlan = await request(server)
      .post('/api/v1/workforce-plans')
      .set('Cookie', cookie)
      .send({
        name: 'Plan from approved scenario option',
        selectedScenarioId: updatedScenario.body.id,
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
      })
      .expect(201);
    expect(scenarioPlan.body).toMatchObject({
      selectedScenarioId: updatedScenario.body.id,
      departmentId: departmentAId,
      currentHeadcount: 2,
      targetHeadcount: 5,
      requiredChange: 3,
      workforceGap: 3,
    });
    await request(server)
      .post(`/api/v1/workforce-plans/${scenarioPlan.body.id}/submit`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    const approvedScenarioPlan = await request(server)
      .post(`/api/v1/workforce-plans/${scenarioPlan.body.id}/approve`)
      .set('Cookie', cookie)
      .send({ reason: 'Approved scenario-to-demand decision chain' })
      .expect(201);
    expect(approvedScenarioPlan.body).toMatchObject({
      selectedScenarioId: updatedScenario.body.id,
      status: 'APPROVED',
      approvalState: 'APPROVED',
    });
    approvedDepartmentAPlanId = approvedScenarioPlan.body.id as string;
    await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${approvedDepartmentAPlanId}`)
      .set('Cookie', cookie)
      .expect(403);
    const viewedPlan = await request(server)
      .get(`/api/v1/workforce-plans/${plan.body.id}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(viewedPlan.body.auditHistory.map((entry: { action: string }) => entry.action)).toEqual(
      expect.arrayContaining([
        'WORKFORCE_PLAN_CREATED',
        'WORKFORCE_PLAN_UPDATED',
        'WORKFORCE_PLAN_SUBMITTED',
        'WORKFORCE_PLAN_REJECTED',
        'WORKFORCE_PLAN_APPROVED',
      ]),
    );
    const departmentPlans = await request(server).get('/api/v1/workforce-plans').set('Cookie', cookie).expect(200);
    expect(
      departmentPlans.body.every(
        (entry: { organizationId: string; departmentId: string }) =>
          entry.organizationId === org1Id && entry.departmentId === departmentAId,
      ),
    ).toBe(true);
  });

  it('limits Executive + ORGANIZATION to its tenant while allowing its whole organization', async () => {
    const cookie = await login(organizationExecutive);
    const list = await request(server).get(`/api/v1/people?organizationId=${org2Id}`).set('Cookie', cookie).expect(200);
    expect(list.body.some((entry: { id: string }) => entry.id === departmentBEmployeeId)).toBe(true);
    expect(list.body.some((entry: { id: string }) => entry.id === foreignEmployeeId)).toBe(false);
    await request(server).get(`/api/v1/people/${foreignEmployeeId}`).set('Cookie', cookie).expect(404);
    const departments = await request(server).get('/api/v1/organization/departments').set('Cookie', cookie).expect(200);
    expect(departments.body.map((entry: { id: string }) => entry.id).sort()).toEqual(
      [departmentAId, departmentBId].sort(),
    );

    const engagement = await request(server)
      .get(`/api/v1/engagement/pulses/${ownPulseId}/analytics`)
      .set('Cookie', cookie)
      .expect(200);
    expect(engagement.body).toMatchObject({ responseCount: 10, average: 3, available: true });
    expect(engagement.body.comments).toHaveLength(10);
    await request(server)
      .get(`/api/v1/engagement/pulses/${foreignPulseId}/analytics`)
      .set('Cookie', cookie)
      .expect(404);

    const insights = await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200);
    expect(insights.body.scope).toBe('Whole organization');
    expect(insights.body.audit.length).toBeGreaterThan(0);
    expect(insights.body.audit.some((entry: { action: string }) => entry.action === 'ORG_TWO_SECRET')).toBe(false);

    await request(server)
      .get(`/api/v1/insights/workforce?from=2026-09-01&to=2026-10-31&departmentId=${departmentAId}`)
      .set('Cookie', cookie)
      .expect(400);
    const workforce = await request(server)
      .get('/api/v1/insights/workforce?from=2026-09-01&to=2026-10-31')
      .set('Cookie', cookie)
      .expect(200);
    expect(workforce.body.metrics).toMatchObject({ headcount: 5, active: 5, attendanceRecordsInRange: 2 });
    expect(workforce.body.trends.performance).toEqual([
      { date: '2026-10-01', completedReviews: 2, ratedReviews: 2, averageRating: 3 },
    ]);
    expect(workforce.body.trends.engagement[0]).toMatchObject({ responseCount: 10, averageScore: 3 });

    const headcount = await request(server)
      .get('/api/v1/insights/history/headcount?from=2026-09-30&to=2026-10-02')
      .set('Cookie', cookie)
      .expect(200);
    expect(headcount.body.points).toEqual([
      { date: '2026-09-30', headcount: 5, inactive: 0 },
      { date: '2026-10-01', headcount: 5, inactive: 0 },
      { date: '2026-10-02', headcount: 4, inactive: 1 },
    ]);
    const joinsExits = await request(server)
      .get('/api/v1/insights/history/joins-exits?from=2026-09-01&to=2026-10-02')
      .set('Cookie', cookie)
      .expect(200);
    expect(joinsExits.body.points).toEqual([
      { date: '2026-09-01', joins: 5, exits: 0 },
      { date: '2026-10-02', joins: 0, exits: 1 },
    ]);

    const explainable = await request(server)
      .get(`/api/v1/insights/explainable?organizationId=${org2Id}&departmentId=${departmentAId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(explainable.body.scope).toBe('ORGANIZATION');
    expect(
      explainable.body.insights.every((insight: { organizationId: string }) => insight.organizationId === org1Id),
    ).toBe(true);
    expect(explainable.body.insights.some((insight: { type: string }) => insight.type === 'HIRING_GAP')).toBe(true);

    await request(server).get(`/api/v1/scenarios/${foreignScenarioId}`).set('Cookie', cookie).expect(404);
    const scenario = await request(server)
      .post('/api/v1/scenarios')
      .set('Cookie', cookie)
      .send({
        name: 'Organization capacity option',
        baselineFrom: '2026-10-01',
        baselineTo: '2026-10-01',
        assumptions: { addEmployees: 1, hiringTargetAdjustment: 1 },
      })
      .expect(201);
    expect(scenario.body).toMatchObject({
      organizationId: org1Id,
      departmentId: null,
      result: { baselineHeadcount: 5, scenarioHeadcount: 6, baselineHiringTarget: 1, scenarioHiringTarget: 2 },
    });
    const organizationScenarios = await request(server).get('/api/v1/scenarios').set('Cookie', cookie).expect(200);
    expect(
      organizationScenarios.body.every((entry: { organizationId: string }) => entry.organizationId === org1Id),
    ).toBe(true);

    await request(server).get(`/api/v1/workforce-plans/${foreignPlanId}`).set('Cookie', cookie).expect(404);
    const plan = await request(server)
      .post('/api/v1/workforce-plans')
      .set('Cookie', cookie)
      .send({
        name: 'Organization workforce plan',
        planningPeriodStart: '2026-10-01',
        planningPeriodEnd: '2027-03-31',
        baselineDate: '2026-10-01',
        targetHeadcount: 7,
      })
      .expect(201);
    expect(plan.body).toMatchObject({
      organizationId: org1Id,
      departmentId: null,
      currentHeadcount: 5,
      targetHeadcount: 7,
      workforceGap: 2,
      departmentAllocation: null,
      teamAllocation: null,
    });
    const organizationPlans = await request(server).get('/api/v1/workforce-plans').set('Cookie', cookie).expect(200);
    expect(organizationPlans.body.every((entry: { organizationId: string }) => entry.organizationId === org1Id)).toBe(
      true,
    );
    await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${approvedDepartmentAPlanId}`)
      .set('Cookie', cookie)
      .expect(403);
  });

  it('limits HR + ORGANIZATION to its tenant and rejects cross-tenant resource IDs', async () => {
    const cookie = await login(hr);
    const list = await request(server)
      .get(`/api/v1/people?organizationId=${org2Id}&departmentId=${departmentAId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(list.body.some((entry: { id: string }) => entry.id === departmentBEmployeeId)).toBe(true);
    expect(list.body.some((entry: { id: string }) => entry.id === foreignEmployeeId)).toBe(false);
    await request(server).get(`/api/v1/people/${foreignEmployeeId}`).set('Cookie', cookie).expect(404);
    await request(server)
      .get(`/api/v1/engagement/pulses/${foreignPulseId}/analytics`)
      .set('Cookie', cookie)
      .expect(404);

    await request(server).get(`/api/v1/insights/summary?organizationId=${org2Id}`).set('Cookie', cookie).expect(400);
    const insights = await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200);
    expect(insights.body.audit.length).toBeGreaterThan(0);
    expect(insights.body.audit.some((entry: { action: string }) => entry.action === 'ORG_TWO_SECRET')).toBe(false);
    await request(server)
      .get(`/api/v1/insights/history/headcount?from=2026-09-30&to=2026-10-02&organizationId=${org2Id}`)
      .set('Cookie', cookie)
      .expect(400);
    const history = await request(server)
      .get('/api/v1/insights/history/headcount?from=2026-09-30&to=2026-10-02')
      .set('Cookie', cookie)
      .expect(200);
    expect(history.body.points.at(-1)).toEqual({ date: '2026-10-02', headcount: 4, inactive: 1 });

    const explainable = await request(server)
      .get(`/api/v1/insights/explainable?organizationId=${org2Id}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(explainable.body.scope).toBe('ORGANIZATION');
    expect(
      explainable.body.insights.every((insight: { organizationId: string }) => insight.organizationId === org1Id),
    ).toBe(true);
    expect(await prisma.workforceInsight.count({ where: { organizationId: org2Id } })).toBe(1);
    expect(
      explainable.body.insights.some((insight: { explanation: string }) =>
        insight.explanation.includes('Organization two isolation sentinel'),
      ),
    ).toBe(false);

    await request(server).get(`/api/v1/scenarios/${foreignScenarioId}`).set('Cookie', cookie).expect(404);
    const options = await request(server).get('/api/v1/scenarios/options').set('Cookie', cookie).expect(200);
    expect(options.body.scope).toBe('ORGANIZATION');
    expect(options.body.departments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: departmentAId }),
        expect.objectContaining({ id: departmentBId }),
      ]),
    );
    await request(server).get(`/api/v1/workforce-plans/${foreignPlanId}`).set('Cookie', cookie).expect(404);
    const planOptions = await request(server).get('/api/v1/workforce-plans/options').set('Cookie', cookie).expect(200);
    expect(planOptions.body.scope).toBe('ORGANIZATION');
    expect(planOptions.body.departments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: departmentAId }),
        expect.objectContaining({ id: departmentBId }),
      ]),
    );

    await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${foreignPlanId}`)
      .set('Cookie', cookie)
      .expect(404);
    await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${departmentBPlanId}`)
      .set('Cookie', cookie)
      .expect(409);
    const [candidateCountBefore, employeeCountBefore, jobOpeningCountBefore] = await Promise.all([
      prisma.candidate.count({ where: { organizationId: org1Id } }),
      prisma.employee.count({ where: { organizationId: org1Id } }),
      prisma.jobOpening.count({ where: { organizationId: org1Id } }),
    ]);
    const demand = await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${approvedDepartmentAPlanId}`)
      .set('Cookie', cookie)
      .expect(201);
    expect(demand.body).toMatchObject({
      organizationId: org1Id,
      departmentId: departmentAId,
      workforcePlanId: approvedDepartmentAPlanId,
      requiredHeadcount: 3,
      teamAllocation: null,
      status: 'OPEN',
    });
    const [candidateCountAfter, employeeCountAfter, jobOpeningCountAfter] = await Promise.all([
      prisma.candidate.count({ where: { organizationId: org1Id } }),
      prisma.employee.count({ where: { organizationId: org1Id } }),
      prisma.jobOpening.count({ where: { organizationId: org1Id } }),
    ]);
    expect(candidateCountAfter).toBe(candidateCountBefore);
    expect(employeeCountAfter).toBe(employeeCountBefore);
    expect(jobOpeningCountAfter).toBe(jobOpeningCountBefore);
    await request(server)
      .post(`/api/v1/recruitment/demands/from-workforce-plan/${approvedDepartmentAPlanId}`)
      .set('Cookie', cookie)
      .expect(409);
    const hrDemands = await request(server).get('/api/v1/recruitment/demands').set('Cookie', cookie).expect(200);
    expect(hrDemands.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: demand.body.id,
          organizationId: org1Id,
          workforcePlanId: approvedDepartmentAPlanId,
        }),
      ]),
    );
    expect(hrDemands.body.every((entry: { organizationId: string }) => entry.organizationId === org1Id)).toBe(true);
    const linkedPlan = await request(server)
      .get(`/api/v1/workforce-plans/${approvedDepartmentAPlanId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(linkedPlan.body.recruitmentDemand).toMatchObject({
      id: demand.body.id,
      requiredHeadcount: 3,
      status: 'OPEN',
    });
    expect(linkedPlan.body.selectedScenario).toMatchObject({ id: expect.any(String), version: 2 });
    const linkedScenario = await request(server)
      .get(`/api/v1/scenarios/${linkedPlan.body.selectedScenario.id as string}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(linkedScenario.body.result.relatedHiringGap.relatedInsightIds).toContain(departmentHiringGapInsightId);
    expect(linkedPlan.body.auditHistory.map((entry: { action: string }) => entry.action)).toContain(
      'WORKFORCE_PLAN_RECRUITMENT_LINKED',
    );
    const demandAudit = await prisma.auditLog.findFirst({
      where: {
        organizationId: org1Id,
        resourceType: 'RecruitmentDemand',
        resourceId: demand.body.id as string,
        action: 'RECRUITMENT_DEMAND_CREATED',
      },
    });
    expect(demandAudit).not.toBeNull();

    const executiveCookie = await login(organizationExecutive);
    const executiveDemands = await request(server)
      .get('/api/v1/recruitment/demands')
      .set('Cookie', executiveCookie)
      .expect(200);
    expect(executiveDemands.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: demand.body.id })]));
    const departmentCookie = await login(departmentExecutive);
    const departmentDemands = await request(server)
      .get('/api/v1/recruitment/demands')
      .set('Cookie', departmentCookie)
      .expect(200);
    expect(departmentDemands.body).toEqual([
      expect.objectContaining({ id: demand.body.id, departmentId: departmentAId }),
    ]);
  });
});
