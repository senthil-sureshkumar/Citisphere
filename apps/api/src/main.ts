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
import { jsonBodyParser } from './common/request-body-limits';
import { AllExceptionsFilter } from './operations/all-exceptions.filter';
import { OperationsService } from './operations/operations.service';
import { assertRuntimeConfiguration } from './configuration';
import { isProductionLike } from './runtime-environment';

async function bootstrap() {
  assertRuntimeConfiguration();
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  if (process.env.TRUST_PROXY === 'true') app.getHttpAdapter().getInstance().set('trust proxy', 1);
  const operations = app.get(OperationsService);
  app.use(jsonBodyParser());
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: isProductionLike() ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
    }),
  );
  app.use(cookieParser());
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use((request: Request, response: Response, next: NextFunction) => {
    const startedAt = process.hrtime.bigint();
    const supplied = request.header('x-request-id')?.trim();
    const requestId = supplied && /^[A-Za-z0-9._:-]{1,128}$/.test(supplied) ? supplied : randomUUID();
    response.setHeader('x-request-id', requestId);
    response.once('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      // Only matched routes become metric labels: raw unmatched paths are attacker-controlled and unbounded.
      const route = (request.route as { path?: string } | undefined)?.path ?? 'unmatched';
      operations.recordRequest(request.method, route, response.statusCode, durationMs);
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
  if (!isProductionLike() || process.env.ENABLE_API_DOCS === 'true') {
    const swagger = new DocumentBuilder()
      .setTitle('CitiSphere API')
      .setDescription('CitiSphere people operations API')
      .setVersion(process.env.APP_VERSION ?? '0.2.0')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));
  }
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 4000), '0.0.0.0');
}

void bootstrap();
