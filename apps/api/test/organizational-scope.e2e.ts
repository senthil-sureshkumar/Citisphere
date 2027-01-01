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
  let employeeDocumentId: string;
  let departmentBEmployeeDocumentId: string;
  let foreignEmployeeDocumentId: string;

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
    return {
      userId: user.id,
      email: input.email,
      organizationSlug: input.organizationSlug,
      employeeId: user.employee!.id,
    };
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

    const [employeeDocument, departmentBEmployeeDocument, foreignEmployeeDocument] = await Promise.all([
      prisma.employeeDocument.create({
        data: {
          organizationId: org1.id,
          employeeId: employee.employeeId,
          category: 'IDENTITY',
          title: 'Employee private document',
          fileName: 'employee-private.txt',
          storageKey: 'e2e/org-one/employee-private.txt',
          contentType: 'text/plain',
          sizeBytes: 8,
        },
      }),
      prisma.employeeDocument.create({
        data: {
          organizationId: org1.id,
          employeeId: departmentBEmployee.id,
          category: 'CONTRACT',
          title: 'Department B private document',
          fileName: 'department-b-private.txt',
          storageKey: 'e2e/org-one/department-b-private.txt',
          contentType: 'text/plain',
          sizeBytes: 8,
        },
      }),
      prisma.employeeDocument.create({
        data: {
          organizationId: org2.id,
          employeeId: foreignEmployee.id,
          category: 'CONTRACT',
          title: 'Foreign private document',
          fileName: 'foreign-private.txt',
          storageKey: 'e2e/org-two/foreign-private.txt',
          contentType: 'text/plain',
          sizeBytes: 8,
        },
      }),
    ]);
    employeeDocumentId = employeeDocument.id;
    departmentBEmployeeDocumentId = departmentBEmployeeDocument.id;
    foreignEmployeeDocumentId = foreignEmployeeDocument.id;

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
          status: 'CLOSED',
          minimumResponses: 5,
          opensAt: new Date('2026-10-01T00:00:00.000Z'),
          closesAt: new Date('2026-10-20T00:00:00.000Z'),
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
    // Fixed timestamp: the workforce-trend assertions query a fixed date range, so this must not follow the clock.
    const engagementResponseAt = new Date('2026-10-15T12:00:00.000Z');
    await prisma.engagementResponse.createMany({
      data: [
        ...Array.from({ length: 5 }, (_, index) => ({
          organizationId: org1.id,
          pulseId: ownPulse.id,
          departmentId: departmentA.id,
          respondentHash: `department-a-${index}`,
          score: 5,
          comment: `department-a-comment-${index}`,
          createdAt: engagementResponseAt,
        })),
        ...Array.from({ length: 5 }, (_, index) => ({
          organizationId: org1.id,
          pulseId: ownPulse.id,
          departmentId: departmentB.id,
          respondentHash: `department-b-${index}`,
          score: 1,
          comment: `department-b-comment-${index}`,
          createdAt: engagementResponseAt,
        })),
        {
          organizationId: org2.id,
          pulseId: foreignPulse.id,
          departmentId: departmentD.id,
          respondentHash: 'foreign-response',
          score: 2,
          comment: 'foreign-comment',
          createdAt: engagementResponseAt,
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

  const loginCookies = new Map<string, string>();

  async function login(principal: Principal) {
    const existingCookie = loginCookies.get(principal.userId);
    if (existingCookie) return existingCookie;

    const response = await request(server).post('/api/v1/auth/login').send({
      organizationSlug: principal.organizationSlug,
      email: principal.email,
      password,
    });
    expect(response.status).toBe(201);
    const setCookie = response.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie?.[0]).toBeDefined();
    const cookie = setCookie![0]!.split(';', 1)[0]!;
    loginCookies.set(principal.userId, cookie);
    return cookie;
  }

  it('protects employee documents from executives and cross-tenant identifiers while preserving self and HR access', async () => {
    const employeeCookie = await login(employee);
    const employeeDocuments = await request(server).get('/api/v1/documents').set('Cookie', employeeCookie).expect(200);
    expect(employeeDocuments.body).toEqual([
      expect.objectContaining({ id: employeeDocumentId, employeeId: employee.employeeId }),
    ]);
    await request(server)
      .get(`/api/v1/documents/${departmentBEmployeeDocumentId}/download-url`)
      .set('Cookie', employeeCookie)
      .expect(404);

    for (const executive of [departmentExecutive, organizationExecutive]) {
      const executiveCookie = await login(executive);
      const documents = await request(server).get('/api/v1/documents').set('Cookie', executiveCookie).expect(200);
      expect(documents.body).toEqual([]);
      await request(server)
        .get(`/api/v1/documents/${employeeDocumentId}/download-url`)
        .set('Cookie', executiveCookie)
        .expect(404);
      await request(server)
        .get(`/api/v1/documents/${departmentBEmployeeDocumentId}/content`)
        .set('Cookie', executiveCookie)
        .expect(404);
    }

    const hrCookie = await login(hr);
    const hrDocuments = await request(server).get('/api/v1/documents').set('Cookie', hrCookie).expect(200);
    expect(hrDocuments.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: employeeDocumentId }),
        expect.objectContaining({ id: departmentBEmployeeDocumentId }),
      ]),
    );
    expect(hrDocuments.body.some((document: { id: string }) => document.id === foreignEmployeeDocumentId)).toBe(false);
    const hrPersonalDocuments = await request(server)
      .get('/api/v1/documents?scope=mine')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(hrPersonalDocuments.body).toEqual([]);
    await request(server)
      .get(`/api/v1/documents/${departmentBEmployeeDocumentId}/download-url`)
      .set('Cookie', hrCookie)
      .expect(200);
    await request(server)
      .get(`/api/v1/documents/${foreignEmployeeDocumentId}/download-url`)
      .set('Cookie', hrCookie)
      .expect(404);
  });

  describe('document deletion follows who uploaded the document', () => {
    const upload = (cookie: string, employeeId?: string) =>
      request(server)
        .post(
          `/api/v1/documents/upload?${new URLSearchParams({
            category: 'OTHER',
            title: 'Deletion rule fixture',
            fileName: 'fixture.txt',
            ...(employeeId ? { employeeId } : {}),
          })}`,
        )
        .set('Cookie', cookie)
        .set('Content-Type', 'text/plain')
        .send('fixture')
        .expect(201);
    const exists = async (id: string) => (await prisma.employeeDocument.count({ where: { id } })) === 1;

    it('lets an employee delete a document they uploaded themselves', async () => {
      const employeeCookie = await login(employee);
      const own = await upload(employeeCookie);
      await request(server).delete(`/api/v1/documents/${own.body.id}`).set('Cookie', employeeCookie).expect(200);
      expect(await exists(own.body.id)).toBe(false);
    });

    it('stops an employee deleting a document HR added to their record', async () => {
      const hrCookie = await login(hr);
      const issued = await upload(hrCookie, employee.employeeId);
      await request(server)
        .delete(`/api/v1/documents/${issued.body.id}`)
        .set('Cookie', await login(employee))
        .expect(403);
      expect(await exists(issued.body.id)).toBe(true);
      await request(server).delete(`/api/v1/documents/${issued.body.id}`).set('Cookie', hrCookie).expect(200);
    });

    it('treats a document with no recorded uploader as HR-issued', async () => {
      await request(server)
        .delete(`/api/v1/documents/${employeeDocumentId}`)
        .set('Cookie', await login(employee))
        .expect(403);
      expect(await exists(employeeDocumentId)).toBe(true);

      const legacy = await prisma.employeeDocument.create({
        data: {
          organizationId: org1Id,
          employeeId: employee.employeeId,
          category: 'OTHER',
          title: 'Legacy document',
          fileName: 'legacy.txt',
          storageKey: 'e2e/org-one/legacy.txt',
          contentType: 'text/plain',
          sizeBytes: 6,
        },
      });
      await request(server)
        .delete(`/api/v1/documents/${legacy.id}`)
        .set('Cookie', await login(hr))
        .expect(200);
      expect(await exists(legacy.id)).toBe(false);
    });

    it('does not let executives or other tenants delete a document', async () => {
      await request(server)
        .delete(`/api/v1/documents/${employeeDocumentId}`)
        .set('Cookie', await login(organizationExecutive))
        .expect(403);
      await request(server)
        .delete(`/api/v1/documents/${foreignEmployeeDocumentId}`)
        .set('Cookie', await login(hr))
        .expect(404);
      expect(await exists(foreignEmployeeDocumentId)).toBe(true);
    });
  });

  it('keeps profile photos private to self and organization HR', async () => {
    const employeeCookie = await login(employee);
    const image = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]);
    await request(server)
      .put('/api/v1/profile/photo')
      .set('Cookie', employeeCookie)
      .send({ fileName: 'profile.png', contentType: 'image/png', contentBase64: image.toString('base64') })
      .expect(200);
    await request(server).get('/api/v1/profile/photo').set('Cookie', employeeCookie).expect(200);

    const hrCookie = await login(hr);
    await request(server).get(`/api/v1/profile/photo/${employee.employeeId}`).set('Cookie', hrCookie).expect(200);
    await request(server).get(`/api/v1/profile/photo/${foreignEmployeeId}`).set('Cookie', hrCookie).expect(404);

    for (const executive of [departmentExecutive, organizationExecutive]) {
      const executiveCookie = await login(executive);
      await request(server)
        .get(`/api/v1/profile/photo/${employee.employeeId}`)
        .set('Cookie', executiveCookie)
        .expect(403);
    }

    await request(server).delete('/api/v1/profile/photo').set('Cookie', employeeCookie).expect(200);
    expect(await prisma.employeeProfilePhoto.findUnique({ where: { employeeId: employee.employeeId } })).toBeNull();
  });

  it('keeps candidate application PII restricted to organization HR', async () => {
    for (const executive of [departmentExecutive, organizationExecutive]) {
      const executiveCookie = await login(executive);
      await request(server).get('/api/v1/recruitment/applications').set('Cookie', executiveCookie).expect(403);
    }

    const hrCookie = await login(hr);
    await request(server).get('/api/v1/recruitment/applications').set('Cookie', hrCookie).expect(200);
  });

  it('supports employee leave application and HR decision while denying unauthorized and cross-tenant decisions', async () => {
    const hrCookie = await login(hr);
    const employeeCookie = await login(employee);
    const departmentExecutiveCookie = await login(departmentExecutive);
    // Next year, so the dates never fall into a closed year. Monday, Tuesday and Wednesday of one week.
    const leaveYear = new Date().getUTCFullYear() + 1;
    const monday = 1 + ((8 - new Date(Date.UTC(leaveYear, 11, 1)).getUTCDay()) % 7);
    const day = (offset: number) => `${leaveYear}-12-${String(monday + offset).padStart(2, '0')}`;
    const policy = await request(server)
      .post('/api/v1/leave/policies')
      .set('Cookie', hrCookie)
      .send({ code: 'E2E', name: 'E2E annual leave', annualDays: 12 })
      .expect(201);
    const leaveRequest = await request(server)
      .post('/api/v1/leave/requests')
      .set('Cookie', employeeCookie)
      .send({
        policyId: policy.body.id as string,
        startDate: day(0),
        endDate: day(1),
        reason: 'E2E leave workflow',
      })
      .expect(201);
    expect(leaveRequest.body).toMatchObject({
      organizationId: org1Id,
      employeeId: employee.employeeId,
      status: 'PENDING',
    });

    await request(server)
      .patch(`/api/v1/leave/requests/${leaveRequest.body.id as string}/decision`)
      .set('Cookie', departmentExecutiveCookie)
      .send({ decision: 'APPROVED', note: 'Unauthorized attempt' })
      .expect(403);

    const foreignPolicy = await prisma.leavePolicy.create({
      data: { organizationId: org2Id, code: 'E2E', name: 'Foreign leave', annualDays: 10 },
    });
    const foreignLeaveRequest = await prisma.leaveRequest.create({
      data: {
        organizationId: org2Id,
        employeeId: foreignEmployeeId,
        policyId: foreignPolicy.id,
        startDate: new Date(day(2)),
        endDate: new Date(day(2)),
        days: 1,
        reason: 'Cross-tenant sentinel',
      },
    });
    await request(server)
      .patch(`/api/v1/leave/requests/${foreignLeaveRequest.id}/decision`)
      .set('Cookie', hrCookie)
      .send({ decision: 'APPROVED', note: 'Cross-tenant attempt' })
      .expect(404);

    const approved = await request(server)
      .patch(`/api/v1/leave/requests/${leaveRequest.body.id as string}/decision`)
      .set('Cookie', hrCookie)
      .send({ decision: 'APPROVED', note: 'Approved by HR' })
      .expect(200);
    expect(approved.body).toMatchObject({ status: 'APPROVED', reviewerUserId: hr.userId });
    const balance = await prisma.leaveBalance.findUniqueOrThrow({
      where: {
        organizationId_employeeId_policyId_year: {
          organizationId: org1Id,
          employeeId: employee.employeeId,
          policyId: policy.body.id as string,
          year: leaveYear,
        },
      },
    });
    expect(Number(balance.pending)).toBe(0);
    expect(Number(balance.used)).toBe(2);
  });

  it('enforces payroll transition order and HR/executive authorization', async () => {
    const employeeCookie = await login(employee);
    const hrCookie = await login(hr);
    const executiveCookie = await login(organizationExecutive);
    await request(server).get('/api/v1/payroll/runs').set('Cookie', employeeCookie).expect(403);

    const run = await request(server)
      .post('/api/v1/payroll/runs')
      .set('Cookie', hrCookie)
      .send({
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        payDate: '2026-12-01',
        currency: 'INR',
        items: [{ employeeId: employee.employeeId, basePay: 50000 }],
      })
      .expect(201);
    await request(server)
      .patch(`/api/v1/payroll/runs/${run.body.id as string}/status`)
      .set('Cookie', hrCookie)
      .send({ status: 'READY' })
      .expect(400);
    for (const status of ['VALIDATING', 'READY'] as const) {
      const response = await request(server)
        .patch(`/api/v1/payroll/runs/${run.body.id as string}/status`)
        .set('Cookie', hrCookie)
        .send({ status })
        .expect(200);
      expect(response.body.status).toBe(status);
    }
    await request(server)
      .patch(`/api/v1/payroll/runs/${run.body.id as string}/status`)
      .set('Cookie', hrCookie)
      .send({ status: 'APPROVED' })
      .expect(403);
    const approved = await request(server)
      .patch(`/api/v1/payroll/runs/${run.body.id as string}/status`)
      .set('Cookie', executiveCookie)
      .send({ status: 'APPROVED' })
      .expect(200);
    expect(approved.body).toMatchObject({ status: 'APPROVED', approvedByUserId: organizationExecutive.userId });
    const paid = await request(server)
      .patch(`/api/v1/payroll/runs/${run.body.id as string}/status`)
      .set('Cookie', hrCookie)
      .send({ status: 'PAID' })
      .expect(200);
    expect(paid.body.status).toBe('PAID');
    expect(paid.body.items).toEqual([expect.objectContaining({ employeeId: employee.employeeId, status: 'PAID' })]);
  });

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
    await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/submit`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);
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
    await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/submit`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    // Separation of duties: the plan's author cannot approve it; an independent Executive decides.
    await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/approve`)
      .set('Cookie', cookie)
      .send({ reason: 'Approving my own plan' })
      .expect(403);
    const independentCookie = await login(organizationExecutive);
    const approvedPlan = await request(server)
      .post(`/api/v1/workforce-plans/${plan.body.id}/approve`)
      .set('Cookie', independentCookie)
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
      .set('Cookie', independentCookie)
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

  it('limits Executive + ORGANIZATION to its tenant; the employee directory stays with HR', async () => {
    const cookie = await login(organizationExecutive);
    const list = await request(server).get(`/api/v1/people?organizationId=${org2Id}`).set('Cookie', cookie).expect(200);
    // PRODUCT_ACCESS_MATRIX: an Executive has no access to directory administration, only to aggregates.
    expect(list.body.map((entry: { id: string }) => entry.id)).toEqual([organizationExecutive.employeeId]);
    await request(server).get(`/api/v1/people/${departmentBEmployeeId}`).set('Cookie', cookie).expect(404);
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
    const access = await request(server).get('/api/v1/invitations/users/access').set('Cookie', cookie).expect(200);
    expect(access.body.every((entry: { employee: { id: string } }) => entry.employee.id !== foreignEmployeeId)).toBe(
      true,
    );
    const foreignUser = await prisma.employee.findUniqueOrThrow({
      where: { id: foreignEmployeeId },
      select: { userId: true },
    });
    await request(server)
      .put(`/api/v1/invitations/users/${foreignUser.userId}/access`)
      .set('Cookie', cookie)
      .send({ roleCode: 'EXECUTIVE', scopeType: 'ORGANIZATION' })
      .expect(404);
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
    const openingInput = {
      recruitmentDemandId: demand.body.id as string,
      departmentId: departmentAId,
      headcount: 3,
      title: 'Platform Engineers',
      description: 'Reviewed opening created from approved workforce demand.',
      location: 'Bengaluru',
      employmentType: 'Full-time',
      status: 'DRAFT',
    };
    await request(server)
      .post('/api/v1/recruitment/jobs')
      .set('Cookie', executiveCookie)
      .send(openingInput)
      .expect(403);
    await request(server)
      .post('/api/v1/recruitment/jobs')
      .set('Cookie', cookie)
      .send({ ...openingInput, recruitmentDemandId: 'foreign-or-missing-demand' })
      .expect(404);
    await request(server)
      .post('/api/v1/recruitment/jobs')
      .set('Cookie', cookie)
      .send({ ...openingInput, departmentId: departmentBId })
      .expect(400);
    await request(server)
      .post('/api/v1/recruitment/jobs')
      .set('Cookie', cookie)
      .send({ ...openingInput, headcount: 2 })
      .expect(400);
    const opening = await request(server)
      .post('/api/v1/recruitment/jobs')
      .set('Cookie', cookie)
      .send(openingInput)
      .expect(201);
    expect(opening.body).toMatchObject({
      organizationId: org1Id,
      departmentId: departmentAId,
      recruitmentDemandId: demand.body.id,
      headcount: 3,
      title: 'Platform Engineers',
      status: 'DRAFT',
      recruitmentDemand: {
        id: demand.body.id,
        requiredHeadcount: 3,
        workforcePlan: { id: approvedDepartmentAPlanId },
      },
    });
    await request(server).post('/api/v1/recruitment/jobs').set('Cookie', cookie).send(openingInput).expect(409);

    const persistedOpening = await prisma.jobOpening.findUniqueOrThrow({
      where: { recruitmentDemandId: demand.body.id as string },
    });
    expect(persistedOpening).toMatchObject({
      id: opening.body.id,
      organizationId: org1Id,
      departmentId: departmentAId,
      headcount: 3,
    });
    expect(await prisma.candidate.count({ where: { organizationId: org1Id } })).toBe(candidateCountBefore);
    expect(await prisma.employee.count({ where: { organizationId: org1Id } })).toBe(employeeCountBefore);
    expect(await prisma.jobOpening.count({ where: { organizationId: org1Id } })).toBe(jobOpeningCountBefore + 1);
    const openingAudit = await prisma.auditLog.findFirst({
      where: {
        organizationId: org1Id,
        resourceType: 'RecruitmentDemand',
        resourceId: demand.body.id as string,
        action: 'RECRUITMENT_DEMAND_JOB_OPENING_LINKED',
      },
    });
    expect(openingAudit).not.toBeNull();

    await request(server)
      .patch(`/api/v1/recruitment/jobs/${opening.body.id as string}`)
      .set('Cookie', cookie)
      .send({ status: 'OPEN' })
      .expect(200);

    const linkedDemands = await request(server).get('/api/v1/recruitment/demands').set('Cookie', cookie).expect(200);
    expect(linkedDemands.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: demand.body.id,
          jobOpening: expect.objectContaining({ id: opening.body.id, headcount: 3, status: 'OPEN' }),
        }),
      ]),
    );
    const executiveDemands = await request(server)
      .get('/api/v1/recruitment/demands')
      .set('Cookie', executiveCookie)
      .expect(200);
    expect(executiveDemands.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: demand.body.id,
          jobOpening: expect.objectContaining({ id: opening.body.id, headcount: 3 }),
        }),
      ]),
    );
    const departmentCookie = await login(departmentExecutive);
    const departmentDemands = await request(server)
      .get('/api/v1/recruitment/demands')
      .set('Cookie', departmentCookie)
      .expect(200);
    expect(departmentDemands.body).toEqual([
      expect.objectContaining({ id: demand.body.id, departmentId: departmentAId }),
    ]);

    const application = await request(server)
      .post('/api/v1/recruitment/applications')
      .set('Cookie', cookie)
      .send({
        jobOpeningId: opening.body.id as string,
        firstName: 'Release',
        lastName: 'Candidate',
        email: 'release-candidate@scope-one.test',
        phone: '+91-9000000000',
        source: 'E2E release verification',
        note: 'Consequential recruitment workflow coverage',
      })
      .expect(201);
    expect(application.body.candidate).toMatchObject({
      organizationId: org1Id,
      email: 'release-candidate@scope-one.test',
      phone: '+91-9000000000',
      source: 'E2E release verification',
    });
    for (const stage of ['SCREENING', 'INTERVIEW', 'OFFER'] as const) {
      const response = await request(server)
        .patch(`/api/v1/recruitment/applications/${application.body.id as string}/stage`)
        .set('Cookie', cookie)
        .send({ stage, note: `Moved to ${stage}` })
        .expect(200);
      expect(response.body.stage).toBe(stage);
    }
    const workforceBeforeHire = await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200);
    const conversion = await request(server)
      .post(`/api/v1/recruitment/applications/${application.body.id as string}/convert`)
      .set('Cookie', cookie)
      .send({
        employeeNumber: 'ONE-RELEASE-HIRE',
        startDate: '2026-12-14',
        departmentId: departmentAId,
        jobTitle: 'Platform Engineer',
      })
      .expect(201);
    expect(conversion.body.employee).toMatchObject({
      organizationId: org1Id,
      employeeNumber: 'ONE-RELEASE-HIRE',
      departmentId: departmentAId,
      status: 'PREBOARDING',
    });
    const workforceAfterHire = await request(server).get('/api/v1/insights/summary').set('Cookie', cookie).expect(200);
    expect(workforceAfterHire.body.metrics.headcount).toBe(workforceBeforeHire.body.metrics.headcount + 1);
    expect(workforceAfterHire.body.metrics.active).toBe(workforceBeforeHire.body.metrics.active);
    expect(
      await prisma.employeeWorkforceFact.findUnique({
        where: { sourceKey: `employee:${conversion.body.employee.id as string}:start` },
      }),
    ).toMatchObject({
      organizationId: org1Id,
      employeeId: conversion.body.employee.id,
      eventType: 'EMPLOYMENT_START',
      status: 'PREBOARDING',
      active: false,
      departmentId: departmentAId,
      effectiveAt: new Date('2026-12-14T00:00:00.000Z'),
      source: 'RECRUITMENT_CONVERSION',
    });
    const persistedApplication = await prisma.jobApplication.findUniqueOrThrow({
      where: { id: application.body.id as string },
    });
    expect(persistedApplication).toMatchObject({
      organizationId: org1Id,
      stage: 'HIRED',
      employeeId: conversion.body.employee.id,
    });
    expect(
      await prisma.auditLog.count({
        where: {
          organizationId: org1Id,
          resourceType: 'JobApplication',
          resourceId: application.body.id as string,
        },
      }),
    ).toBeGreaterThanOrEqual(5);
  });

  it('keeps personal service-request lists self-scoped for HR while preserving the HR operational view', async () => {
    const employeeCookie = await login(employee);
    const hrCookie = await login(hr);
    const created = await request(server)
      .post('/api/v1/service-requests')
      .set('Cookie', employeeCookie)
      .send({
        category: 'Profile correction',
        subject: 'Correct my personal details',
        description: 'Please review the spelling of my personal contact details.',
        priority: 'NORMAL',
      })
      .expect(201);

    const employeePersonal = await request(server)
      .get('/api/v1/service-requests?scope=mine')
      .set('Cookie', employeeCookie)
      .expect(200);
    expect(employeePersonal.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.id })]));

    const hrOperational = await request(server).get('/api/v1/service-requests').set('Cookie', hrCookie).expect(200);
    expect(hrOperational.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.id })]));

    const hrPersonal = await request(server)
      .get('/api/v1/service-requests?scope=mine')
      .set('Cookie', hrCookie)
      .expect(200);
    expect(hrPersonal.body).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.id })]));
  });

  it.each([
    ['Employee', 'employee'],
    ['HR', 'hr'],
    ['Department Executive', 'departmentExecutive'],
    ['Organization Executive', 'organizationExecutive'],
  ] as const)('%s can check in and check out only their own employee identity', async (_label, principalKey) => {
    const principal = { employee, hr, departmentExecutive, organizationExecutive }[principalKey];
    const cookie = await login(principal);

    const initialAttendance = await request(server).get('/api/v1/attendance/today').set('Cookie', cookie).expect(200);
    expect(initialAttendance.body === null || Object.keys(initialAttendance.body).length === 0).toBe(true);
    await request(server)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', cookie)
      .send({ employeeId: departmentBEmployeeId })
      .expect(400);

    const checkedIn = await request(server)
      .post('/api/v1/attendance/check-in')
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    expect(checkedIn.body).toMatchObject({ organizationId: org1Id, employeeId: principal.employeeId });
    expect(checkedIn.body.checkOutAt).toBeNull();

    await request(server).post('/api/v1/attendance/check-in').set('Cookie', cookie).send({}).expect(400);

    const localDateParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(checkedIn.body.checkInAt as string));
    const localDatePart = (type: Intl.DateTimeFormatPartTypes) =>
      Number(localDateParts.find((part) => part.type === type)?.value);
    const expectedWorkDate = new Date(
      Date.UTC(localDatePart('year'), localDatePart('month') - 1, localDatePart('day')),
    );
    expect(checkedIn.body.workDate).toBe(expectedWorkDate.toISOString());

    const persistedCheckIn = await prisma.attendanceEntry.findUniqueOrThrow({
      where: {
        organizationId_employeeId_workDate: {
          organizationId: org1Id,
          employeeId: principal.employeeId,
          workDate: expectedWorkDate,
        },
      },
    });
    expect(persistedCheckIn.employeeId).toBe(principal.employeeId);
    expect(persistedCheckIn.checkOutAt).toBeNull();

    const refreshed = await request(server).get('/api/v1/attendance/today').set('Cookie', cookie).expect(200);
    expect(refreshed.body).toMatchObject({ id: persistedCheckIn.id, employeeId: principal.employeeId });

    const checkedOut = await request(server)
      .post('/api/v1/attendance/check-out')
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    expect(checkedOut.body).toMatchObject({ id: persistedCheckIn.id, status: 'COMPLETED' });
    expect(checkedOut.body.checkOutAt).toEqual(expect.any(String));

    const persistedCheckOut = await prisma.attendanceEntry.findUniqueOrThrow({ where: { id: persistedCheckIn.id } });
    expect(persistedCheckOut.employeeId).toBe(principal.employeeId);
    expect(persistedCheckOut.checkOutAt).not.toBeNull();
    expect(
      await prisma.attendanceEntry.count({
        where: { organizationId: org1Id, employeeId: departmentBEmployeeId, workDate: persistedCheckIn.workDate },
      }),
    ).toBe(0);
  });

  it.each([
    ['Employee', 'employee'],
    ['HR', 'hr'],
    ['Department Executive', 'departmentExecutive'],
    ['Organization Executive', 'organizationExecutive'],
  ] as const)('%s receives only their own tenant-bound personal activity projection', async (_label, principalKey) => {
    const principal = { employee, hr, departmentExecutive, organizationExecutive }[principalKey];
    const cookie = await login(principal);
    const ownAttendance = await prisma.attendanceEntry.findMany({
      where: { organizationId: org1Id, employeeId: principal.employeeId },
      select: { id: true },
    });
    const otherAttendance = await prisma.attendanceEntry.findMany({
      where: { organizationId: org1Id, employeeId: { not: principal.employeeId } },
      select: { id: true },
    });

    const response = await request(server).get('/api/v1/activity/me').set('Cookie', cookie).expect(200);
    const activityIds = (response.body as Array<{ id: string }>).map((item) => item.id);

    expect(activityIds).toEqual(expect.arrayContaining(ownAttendance.map((item) => `attendance-in-${item.id}`)));
    for (const entry of otherAttendance) {
      expect(activityIds).not.toContain(`attendance-in-${entry.id}`);
      expect(activityIds).not.toContain(`attendance-out-${entry.id}`);
    }
    expect(response.body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ metadata: expect.anything() })]),
    );
  });

  it.each([
    ['Employee', 'employee'],
    ['HR personal workspace', 'hr'],
    ['Department Executive personal workspace', 'departmentExecutive'],
    ['Organization Executive personal workspace', 'organizationExecutive'],
  ] as const)(
    '%s creates a personal goal only for their authenticated employee identity',
    async (_label, principalKey) => {
      const principal = { employee, hr, departmentExecutive, organizationExecutive }[principalKey];
      const cookie = await login(principal);
      const response = await request(server)
        .post('/api/v1/talent/goals/mine')
        .set('Cookie', cookie)
        .send({
          title: `${_label} personal goal`,
          description: 'A self-owned goal created through the personal workspace.',
          successCriteria: 'Complete the stated outcome by the due date.',
          targetDate: '2030-12-01',
        })
        .expect(201);

      expect(response.body).toMatchObject({
        organizationId: org1Id,
        employeeId: principal.employeeId,
        source: 'PERSONAL',
        status: 'NOT_STARTED',
        progress: 0,
      });
      expect(await prisma.performanceGoal.findUnique({ where: { id: response.body.id as string } })).toMatchObject({
        organizationId: org1Id,
        employeeId: principal.employeeId,
        source: 'PERSONAL',
      });
    },
  );

  it('rejects client-selected ownership and preserves HR assigned-goal administration', async () => {
    const employeeCookie = await login(employee);
    await request(server)
      .post('/api/v1/talent/goals/mine')
      .set('Cookie', employeeCookie)
      .send({
        employeeId: departmentBEmployeeId,
        title: 'Invalid ownership attempt',
        description: 'This request must be rejected by DTO validation.',
        successCriteria: 'It must never be created.',
        targetDate: '2030-12-01',
      })
      .expect(400);
    await request(server)
      .post('/api/v1/talent/goals')
      .set('Cookie', employeeCookie)
      .send({
        employeeId: employee.employeeId,
        title: 'Invalid assigned goal',
        description: 'Employees cannot use the HR assignment endpoint.',
        targetDate: '2030-12-01',
      })
      .expect(403);

    const hrCookie = await login(hr);
    const assigned = await request(server)
      .post('/api/v1/talent/goals')
      .set('Cookie', hrCookie)
      .send({
        employeeId: departmentBEmployeeId,
        title: 'HR assigned goal',
        description: 'Existing HR administration remains available.',
        targetDate: '2030-12-01',
      })
      .expect(201);
    expect(assigned.body).toMatchObject({ employeeId: departmentBEmployeeId, source: 'ASSIGNED' });

    await request(server)
      .post('/api/v1/talent/goals')
      .set('Cookie', hrCookie)
      .send({
        employeeId: foreignEmployeeId,
        title: 'Cross-tenant assigned goal',
        description: 'This must not cross the organization boundary.',
        targetDate: '2030-12-01',
      })
      .expect(404);

    await request(server)
      .patch(`/api/v1/talent/goals/${assigned.body.id as string}`)
      .set('Cookie', employeeCookie)
      .send({ progress: 50 })
      .expect(403);
  });

  it('serializes competing final hires without exceeding approved opening capacity', async () => {
    const cookie = await login(hr);
    const plan = await prisma.workforcePlan.create({
      data: {
        organizationId: org1Id,
        departmentId: departmentAId,
        name: 'Concurrency capacity plan',
        planningPeriodStart: new Date('2027-01-01T00:00:00.000Z'),
        planningPeriodEnd: new Date('2027-12-31T00:00:00.000Z'),
        baselineDate: new Date('2026-10-19T00:00:00.000Z'),
        currentHeadcount: 1,
        targetHeadcount: 2,
        requiredChange: 1,
        workforceGap: 1,
        baselineSnapshot: { source: 'concurrency-e2e' },
        ownerUserId: hr.userId,
        createdByUserId: hr.userId,
        status: 'APPROVED',
        approvalState: 'APPROVED',
        decisionByUserId: organizationExecutive.userId,
        decisionAt: new Date(),
      },
    });
    const demand = await prisma.recruitmentDemand.create({
      data: {
        organizationId: org1Id,
        departmentId: departmentAId,
        workforcePlanId: plan.id,
        requiredHeadcount: 1,
        createdByUserId: hr.userId,
      },
    });
    const opening = await prisma.jobOpening.create({
      data: {
        organizationId: org1Id,
        departmentId: departmentAId,
        recruitmentDemandId: demand.id,
        title: 'Capacity Engineer',
        description: 'Controlled concurrency regression opening',
        location: 'Remote',
        employmentType: 'Full-time',
        headcount: 1,
        status: 'OPEN',
        createdByUserId: hr.userId,
      },
    });
    const candidates = await Promise.all(
      ['one', 'two'].map((suffix) =>
        prisma.candidate.create({
          data: {
            organizationId: org1Id,
            firstName: 'Capacity',
            lastName: suffix,
            email: `capacity-${suffix}@scope-one.test`,
            source: 'Concurrency E2E',
          },
        }),
      ),
    );
    const applications = await Promise.all(
      candidates.map((candidate) =>
        prisma.jobApplication.create({
          data: {
            organizationId: org1Id,
            jobOpeningId: opening.id,
            candidateId: candidate.id,
            stage: 'OFFER',
          },
        }),
      ),
    );

    const responses = await Promise.all(
      applications.map((application, index) =>
        request(server)
          .post(`/api/v1/recruitment/applications/${application.id}/convert`)
          .set('Cookie', cookie)
          .send({
            employeeNumber: `ONE-CAPACITY-${index + 1}`,
            startDate: '2027-01-06',
            departmentId: departmentAId,
            jobTitle: 'Capacity Engineer',
          }),
      ),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body.message).toMatch(/capacity|headcount/i);
    expect(await prisma.jobOpening.findUniqueOrThrow({ where: { id: opening.id } })).toMatchObject({
      status: 'CLOSED',
      headcount: 1,
    });
    expect(await prisma.recruitmentDemand.findUniqueOrThrow({ where: { id: demand.id } })).toMatchObject({
      status: 'FULFILLED',
      requiredHeadcount: 1,
    });
    expect(await prisma.jobApplication.count({ where: { jobOpeningId: opening.id, stage: 'HIRED' } })).toBe(1);
    expect(
      await prisma.employee.count({ where: { workEmail: { in: candidates.map((candidate) => candidate.email) } } }),
    ).toBe(1);
    expect(await prisma.user.count({ where: { email: { in: candidates.map((candidate) => candidate.email) } } })).toBe(
      1,
    );
    expect(
      await prisma.invitation.count({ where: { email: { in: candidates.map((candidate) => candidate.email) } } }),
    ).toBe(1);
    expect(
      await prisma.lifecyclePlan.count({
        where: { employee: { workEmail: { in: candidates.map((candidate) => candidate.email) } } },
      }),
    ).toBe(1);
  });
});
