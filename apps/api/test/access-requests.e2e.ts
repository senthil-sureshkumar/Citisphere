import { ValidationPipe, VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { getStorageToken, ThrottlerStorageService } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createE2eDatabase, type E2eDatabase } from './e2e-database';

describe('public access requests (API + PostgreSQL)', () => {
  let database: E2eDatabase;
  let prisma: PrismaClient;
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let throttlerStorage: ThrottlerStorageService;
  const valid = {
    fullName: 'Priya Raman',
    workEmail: 'Priya@Acme.example',
    companyName: 'Acme Robotics',
    companySize: '51-200',
    planInterest: 'PROFESSIONAL',
    message: 'We want to replace spreadsheets for HR.',
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_DELIVERY_MODE = 'disabled';
    database = await createE2eDatabase();
    process.env.DATABASE_URL = database.connectionString;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: database.connectionString }, { schema: database.schema }),
    });
    await prisma.$connect();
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
    for (const record of throttlerStorage.storage.values())
      for (const name of record.totalHits.keys()) record.totalHits.set(name, 0);
    await prisma.accessRequest.deleteMany();
  });

  it('stores a request from a signed-out visitor, with the email normalised', async () => {
    await request(server).post('/api/v1/access-requests').send(valid).expect(201, { received: true });
    const rows = await prisma.accessRequest.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ workEmail: 'priya@acme.example', companyName: 'Acme Robotics', status: 'NEW' });
  });

  it('answers a repeat of an open request the same way but stores it once', async () => {
    await request(server).post('/api/v1/access-requests').send(valid).expect(201);
    await request(server).post('/api/v1/access-requests').send(valid).expect(201, { received: true });
    expect(await prisma.accessRequest.count()).toBe(1);
  });

  it('accepts but ignores a submission that fills the hidden field', async () => {
    await request(server)
      .post('/api/v1/access-requests')
      .send({ ...valid, website: 'https://spam.example' })
      .expect(201, { received: true });
    expect(await prisma.accessRequest.count()).toBe(0);
  });

  it('rejects an invalid email, an unknown company size and unexpected fields', async () => {
    await request(server)
      .post('/api/v1/access-requests')
      .send({ ...valid, workEmail: 'not-an-email' })
      .expect(400);
    await request(server)
      .post('/api/v1/access-requests')
      .send({ ...valid, companySize: 'huge' })
      .expect(400);
    await request(server)
      .post('/api/v1/access-requests')
      .send({ ...valid, status: 'CLOSED' })
      .expect(400);
    expect(await prisma.accessRequest.count()).toBe(0);
  });

  it('keeps the list and status changes for the platform operator only', async () => {
    await request(server).post('/api/v1/access-requests').send(valid).expect(201);
    const listed = await request(server).get('/api/v1/platform/access-requests');
    expect([401, 403]).toContain(listed.status);
    const row = await prisma.accessRequest.findFirstOrThrow();
    const changed = await request(server)
      .patch(`/api/v1/platform/access-requests/${row.id}`)
      .send({ status: 'CONTACTED' });
    expect([401, 403]).toContain(changed.status);
    expect((await prisma.accessRequest.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('NEW');
  });
});
