import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import express from 'express';
import { request as httpRequest } from 'node:http';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eDatabase, type E2eDatabase } from './e2e-database';

type Principal = { userId: string; email: string; organizationSlug: string; employeeId: string };

const PASSWORD = 'Upload-E2E-Password-2026!';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const MAX_BYTES = 25_000_000;

describe('streaming document upload (API + PostgreSQL)', () => {
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let storageRoot: string;
  let organizationId: string;
  let employee: Principal;
  let otherEmployee: Principal;
  let hr: Principal;
  let executive: Principal;
  let foreignEmployee: Principal;
  const cookies = new Map<string, string>();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_COOKIE_NAME = 'citisphere_upload_e2e_session';
    storageRoot = await mkdtemp(join(tmpdir(), 'citisphere-upload-e2e-'));
    process.env.STORAGE_ROOT = storageRoot;
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();

    const [org, foreignOrg] = await Promise.all([
      prisma.organization.create({ data: { name: 'Upload One', slug: 'upload-one' } }),
      prisma.organization.create({ data: { name: 'Upload Two', slug: 'upload-two' } }),
    ]);
    organizationId = org.id;
    const [department, foreignDepartment] = await Promise.all([
      prisma.department.create({ data: { organizationId: org.id, code: 'A', name: 'Department A' } }),
      prisma.department.create({ data: { organizationId: foreignOrg.id, code: 'B', name: 'Department B' } }),
    ]);
    const principal = (
      organization: typeof org,
      departmentId: string,
      email: string,
      number: string,
      role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE',
      scope: 'SELF' | 'ORGANIZATION',
    ) => createPrincipal(organization, departmentId, email, number, role, scope);
    [employee, otherEmployee, hr, executive, foreignEmployee] = await Promise.all([
      principal(org, department.id, 'employee@upload-one.test', 'U1', 'EMPLOYEE', 'SELF'),
      principal(org, department.id, 'other@upload-one.test', 'U2', 'EMPLOYEE', 'SELF'),
      principal(org, department.id, 'hr@upload-one.test', 'U3', 'HR', 'ORGANIZATION'),
      principal(org, department.id, 'executive@upload-one.test', 'U4', 'EXECUTIVE', 'ORGANIZATION'),
      principal(foreignOrg, foreignDepartment.id, 'employee@upload-two.test', 'U5', 'EMPLOYEE', 'SELF'),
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
    await app.listen(0);
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
    await database?.dispose();
    await rm(storageRoot, { recursive: true, force: true });
  });

  async function createPrincipal(
    organization: { id: string; slug: string },
    departmentId: string,
    email: string,
    employeeNumber: string,
    role: 'EMPLOYEE' | 'HR' | 'EXECUTIVE',
    scope: 'SELF' | 'ORGANIZATION',
  ): Promise<Principal> {
    const user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email,
        passwordHash: await hash(PASSWORD),
        status: 'ACTIVE',
        employee: {
          create: {
            organizationId: organization.id,
            employeeNumber,
            firstName: role,
            lastName: employeeNumber,
            workEmail: email,
            jobTitle: role,
            departmentId,
            joinedAt: new Date('2025-01-01T00:00:00.000Z'),
          },
        },
        assignments: { create: { organizationId: organization.id, role, scope, departmentId: null } },
      },
      include: { employee: true },
    });
    return { userId: user.id, email, organizationSlug: organization.slug, employeeId: user.employee!.id };
  }

  async function login(principal: Principal) {
    const known = cookies.get(principal.userId);
    if (known) return known;
    const response = await request(server)
      .post('/api/v1/auth/login')
      .send({ organizationSlug: principal.organizationSlug, email: principal.email, password: PASSWORD })
      .expect(201);
    const cookie = (response.headers['set-cookie'] as unknown as string[])[0]!.split(';', 1)[0]!;
    cookies.set(principal.userId, cookie);
    return cookie;
  }

  const query = (extra: Record<string, string> = {}) =>
    new URLSearchParams({ category: 'OTHER', title: 'Upload fixture', fileName: 'fixture.pdf', ...extra }).toString();

  const upload = (
    cookie: string | null,
    body: Buffer,
    extra: Record<string, string> = {},
    type = 'application/pdf',
  ) => {
    const call = request(server)
      .post(`/api/v1/documents/upload?${query(extra)}`)
      .set('Content-Type', type);
    return (cookie ? call.set('Cookie', cookie) : call).send(body);
  };

  const storedFiles = async () => {
    const found: string[] = [];
    const walk = async (directory: string) => {
      for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) await walk(path);
        else found.push(path);
      }
    };
    await walk(storageRoot);
    return found;
  };

  it('refuses an unauthenticated upload before reading the body, even when it is too large', async () => {
    const response = await request(server)
      .post(`/api/v1/documents/upload?${query()}`)
      .set('Content-Type', 'application/pdf')
      .set('Content-Length', String(MAX_BYTES + 1))
      .send(PDF)
      .catch((error: { response?: { status: number } }) => error.response);
    expect(response?.status ?? 401).toBe(401);
    expect(await prisma.employeeDocument.count()).toBe(0);
    expect(await storedFiles()).toEqual([]);
  });

  it('stores a valid upload, records the uploader and audits it', async () => {
    const response = await upload(await login(employee), PDF).expect(201);
    expect(response.body).toMatchObject({
      employeeId: employee.employeeId,
      uploadedByUserId: employee.userId,
      contentType: 'application/pdf',
      sizeBytes: PDF.length,
      fileName: 'fixture.pdf',
    });
    const stored = await prisma.employeeDocument.findUniqueOrThrow({ where: { id: response.body.id } });
    expect(await readFile(join(storageRoot, stored.storageKey))).toEqual(PDF);
    expect(
      await prisma.auditLog.count({
        where: { organizationId, resourceId: stored.id, action: 'EMPLOYEE_DOCUMENT_ADDED' },
      }),
    ).toBe(1);
    expect((await storedFiles()).some((path) => path.endsWith('.part'))).toBe(false);
  });

  it('lets HR upload to another employee, and refuses employees and executives doing the same', async () => {
    await upload(await login(hr), PDF, { employeeId: employee.employeeId }).expect(201);
    await upload(await login(otherEmployee), PDF, { employeeId: employee.employeeId }).expect(403);
    await upload(await login(executive), PDF, { employeeId: employee.employeeId }).expect(403);
  });

  it('never reaches another tenant: an employee identifier from a different organization is not found', async () => {
    const before = await prisma.employeeDocument.count();
    await upload(await login(hr), PDF, { employeeId: foreignEmployee.employeeId }).expect(404);
    expect(await prisma.employeeDocument.count()).toBe(before);
  });

  it('rejects an upload larger than the document limit from its declared length, storing nothing', async () => {
    const before = await storedFiles();
    const cookie = await login(employee);
    const status = await new Promise<number>((resolve, reject) => {
      const address = (app.getHttpServer().address() as { port: number }).port;
      const call = httpRequest(
        {
          port: address,
          method: 'POST',
          path: `/api/v1/documents/upload?${query()}`,
          headers: { 'Content-Type': 'application/pdf', 'Content-Length': MAX_BYTES + 1, Cookie: cookie },
        },
        (response) => {
          resolve(response.statusCode ?? 0);
          call.destroy();
        },
      );
      call.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? undefined : reject(error)));
      call.write(PDF);
    });
    expect(status).toBe(413);
    expect(await storedFiles()).toEqual(before);
  });

  it('rejects a body that is longer than it declared', async () => {
    const cookie = await login(employee);
    const before = await prisma.employeeDocument.count();
    const status = await new Promise<number>((resolve, reject) => {
      const address = (app.getHttpServer().address() as { port: number }).port;
      const call = httpRequest(
        {
          port: address,
          method: 'POST',
          path: `/api/v1/documents/upload?${query()}`,
          headers: { 'Content-Type': 'application/pdf', 'Content-Length': 8, Cookie: cookie },
        },
        (response) => resolve(response.statusCode ?? 0),
      );
      call.on('error', reject);
      call.end(PDF);
    });
    expect([400, 413]).toContain(status);
    expect(await prisma.employeeDocument.count()).toBe(before);
  });

  it('rejects a content type that is not allowed', async () => {
    await upload(await login(employee), PDF, {}, 'application/x-msdownload').expect(415);
    await upload(await login(employee), PDF, {}, 'application/json').expect(415);
  });

  it('rejects content that does not match the declared type', async () => {
    await upload(await login(employee), Buffer.from('MZ not a pdf at all'), {}, 'application/pdf').expect(400);
    await upload(await login(employee), Buffer.from([0x00, 0x01, 0x02]), {}, 'text/plain').expect(400);
  });

  it('rejects an empty upload and a missing title', async () => {
    await upload(await login(employee), Buffer.alloc(0)).expect(400);
    const cookie = await login(employee);
    await request(server)
      .post('/api/v1/documents/upload?category=OTHER&fileName=x.pdf')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/pdf')
      .send(PDF)
      .expect(400);
  });

  it('leaves no row and no file behind when the client disconnects part-way', async () => {
    const cookie = await login(employee);
    const before = { rows: await prisma.employeeDocument.count(), files: await storedFiles() };
    await new Promise<void>((resolve) => {
      const address = (app.getHttpServer().address() as { port: number }).port;
      const call = httpRequest({
        port: address,
        method: 'POST',
        path: `/api/v1/documents/upload?${query()}`,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': 2_000_000, Cookie: cookie },
      });
      call.on('error', () => resolve());
      call.write(Buffer.concat([PDF, Buffer.alloc(500_000, 0x20)]));
      setTimeout(() => call.destroy(), 200);
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await prisma.employeeDocument.count()).toBe(before.rows);
    expect(await storedFiles()).toEqual(before.files);
  });

  it('keeps the document deletion rule for streamed uploads', async () => {
    const issued = await upload(await login(hr), PDF, { employeeId: otherEmployee.employeeId }).expect(201);
    await request(server)
      .delete(`/api/v1/documents/${issued.body.id}`)
      .set('Cookie', await login(otherEmployee))
      .expect(403);
    const own = await upload(await login(otherEmployee), PDF).expect(201);
    await request(server)
      .delete(`/api/v1/documents/${own.body.id}`)
      .set('Cookie', await login(otherEmployee))
      .expect(200);
  });
});
