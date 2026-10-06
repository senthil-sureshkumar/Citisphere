import { Controller, Get, Header, Req, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './common/public.decorator';
import { OperationsService } from './operations/operations.service';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class AppController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operations: OperationsService,
  ) {}

  @Public()
  @SkipThrottle()
  @Get('health')
  health() {
    return {
      service: 'citisphere-api',
      status: 'ok',
      version: process.env.APP_VERSION ?? '0.2.0-alpha.1',
      commit: process.env.APP_COMMIT ?? 'development',
      channel: process.env.APP_RELEASE_CHANNEL ?? 'alpha',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @SkipThrottle()
  @Get('ready')
  async ready() {
    const checkedAt = new Date().toISOString();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      this.operations.setDependency('database', true);
      return { service: 'citisphere-api', status: 'ready', checks: { database: 'ok' }, timestamp: checkedAt };
    } catch {
      this.operations.setDependency('database', false);
      throw new ServiceUnavailableException({
        service: 'citisphere-api',
        status: 'not_ready',
        checks: { database: 'unavailable' },
        timestamp: checkedAt,
      });
    }
  }

  @Public()
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  metrics(@Req() request: Request) {
    const expected = process.env.METRICS_TOKEN?.trim();
    if (expected) {
      const supplied = request.header('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      const expectedBytes = Buffer.from(expected);
      const suppliedBytes = Buffer.from(supplied);
      if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes))
        throw new UnauthorizedException('Metrics credentials are invalid');
    }
    return this.operations.prometheus();
  }
}
