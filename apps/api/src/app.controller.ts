import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from './common/public.decorator';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class AppController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  health() {
    return {
      service: 'citisphere-api',
      status: 'ok',
      version: process.env.APP_VERSION ?? '0.1.0',
      commit: process.env.APP_COMMIT ?? 'development',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  async ready() {
    const checkedAt = new Date().toISOString();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { service: 'citisphere-api', status: 'ready', checks: { database: 'ok' }, timestamp: checkedAt };
    } catch {
      throw new ServiceUnavailableException({ service: 'citisphere-api', status: 'not_ready', checks: { database: 'unavailable' }, timestamp: checkedAt });
    }
  }
}
