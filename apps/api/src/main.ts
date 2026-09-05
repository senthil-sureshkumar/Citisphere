import 'reflect-metadata';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './operations/all-exceptions.filter';
import { OperationsService } from './operations/operations.service';

function assertProductionConfiguration() {
  if (process.env.NODE_ENV !== 'production') return;
  const required = ['DATABASE_URL', 'WEB_ORIGIN', 'PLATFORM_TOKEN_SECRET', 'ENGAGEMENT_ANONYMITY_SECRET', 'METRICS_TOKEN'];
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length) throw new Error(`Missing required production configuration: ${missing.join(', ')}`);
  const origins = process.env.WEB_ORIGIN!.split(',').map((item) => item.trim()).filter(Boolean);
  if (!origins.length || origins.some((origin) => !origin.startsWith('https://'))) throw new Error('WEB_ORIGIN must contain HTTPS origins in production');
  for (const key of ['PLATFORM_TOKEN_SECRET', 'ENGAGEMENT_ANONYMITY_SECRET', 'METRICS_TOKEN']) if (process.env[key]!.length < 32) throw new Error(`${key} must contain at least 32 characters`);
}

async function bootstrap() {
  assertProductionConfiguration();
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const operations = app.get(OperationsService);
  app.use(express.json({ limit: '35mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(helmet());
  app.use(cookieParser());
  app.use((request: Request, response: Response, next: NextFunction) => {
    const startedAt = process.hrtime.bigint();
    const supplied = request.header('x-request-id')?.trim();
    const requestId = supplied && supplied.length <= 128 ? supplied : randomUUID();
    response.setHeader('x-request-id', requestId);
    response.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      operations.recordRequest(request.method, request.route?.path ?? request.path, response.statusCode, durationMs);
    });
    next();
  });
  app.enableCors({
    origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',').map((item) => item.trim()),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    exposedHeaders: ['X-Request-ID'],
    maxAge: 86_400,
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  const swagger = new DocumentBuilder().setTitle('CitiSphere API').setDescription('CitiSphere Core HR alpha API').setVersion(process.env.APP_VERSION ?? '0.2.0-alpha.1').build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));
  await app.listen(Number(process.env.PORT ?? 4000), '0.0.0.0');
}

void bootstrap();
