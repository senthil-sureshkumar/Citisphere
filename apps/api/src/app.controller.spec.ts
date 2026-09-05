import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller';

describe('AppController operational checks', () => {
  it('reports process liveness without querying dependencies', () => {
    const controller = new AppController({} as never);
    expect(controller.health()).toMatchObject({ service: 'citisphere-api', status: 'ok' });
  });

  it('reports readiness when PostgreSQL responds', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
    const controller = new AppController(prisma as never);
    await expect(controller.ready()).resolves.toMatchObject({ status: 'ready', checks: { database: 'ok' } });
  });

  it('returns a service-unavailable error when PostgreSQL is unavailable', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('offline')) };
    const controller = new AppController(prisma as never);
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
