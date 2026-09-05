import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { AppController } from './app.controller';

describe('AppController operational checks', () => {
  const metrics = { setDependency: jest.fn(), prometheus: jest.fn().mockReturnValue('metric 1\n') };
  it('reports process liveness without querying dependencies', () => {
    const controller = new AppController({} as never, {} as never);
    expect(controller.health()).toMatchObject({ service: 'citisphere-api', status: 'ok' });
  });

  it('reports readiness when PostgreSQL responds', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
    const operations = { setDependency: jest.fn() };
    const controller = new AppController(prisma as never, operations as never);
    await expect(controller.ready()).resolves.toMatchObject({ status: 'ready', checks: { database: 'ok' } });
    expect(operations.setDependency).toHaveBeenCalledWith('database', true);
  });

  it('returns a service-unavailable error when PostgreSQL is unavailable', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('offline')) };
    const operations = { setDependency: jest.fn() };
    const controller = new AppController(prisma as never, operations as never);
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(operations.setDependency).toHaveBeenCalledWith('database', false);
  });

  it('protects production metrics when a token is configured', () => {
    const previous = process.env.METRICS_TOKEN;
    process.env.METRICS_TOKEN = '12345678901234567890123456789012';
    const controller = new AppController({} as never, metrics as never);
    const request = { header: jest.fn().mockReturnValue('Bearer wrong') };
    expect(() => controller.metrics(request as never)).toThrow(UnauthorizedException);
    if (previous === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = previous;
  });
});
