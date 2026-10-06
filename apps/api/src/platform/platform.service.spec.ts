import { UnauthorizedException } from '@nestjs/common';
import { PlatformService } from './platform.service';

describe('PlatformService authentication', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('issues and verifies an expiring operator token', () => {
    process.env.NODE_ENV = 'test';
    process.env.PLATFORM_ADMIN_EMAIL = 'operator@example.test';
    process.env.PLATFORM_ADMIN_PASSWORD = 'correct horse battery staple';
    process.env.PLATFORM_TOKEN_SECRET = '12345678901234567890123456789012';
    const service = new PlatformService({} as never);
    const result = service.login({ email: 'operator@example.test', password: 'correct horse battery staple' });
    expect(() => service.authorize(`Bearer ${result.accessToken}`)).not.toThrow();
  });

  it('rejects invalid operator credentials', () => {
    process.env.NODE_ENV = 'test';
    process.env.PLATFORM_ADMIN_EMAIL = 'operator@example.test';
    process.env.PLATFORM_ADMIN_PASSWORD = 'correct horse battery staple';
    const service = new PlatformService({} as never);
    expect(() => service.login({ email: 'operator@example.test', password: 'wrong-password-value' })).toThrow(
      UnauthorizedException,
    );
  });

  it('keeps the local operator token usable when optional env credentials are empty', () => {
    process.env.NODE_ENV = 'development';
    process.env.PLATFORM_ADMIN_EMAIL = '';
    process.env.PLATFORM_ADMIN_PASSWORD = '';
    const service = new PlatformService({} as never);
    const result = service.login({ email: 'owner@citisphere.local', password: 'CitiSphereAdmin2026!' });
    expect(() => service.authorize(`Bearer ${result.accessToken}`)).not.toThrow();
  });

  it('requires the company code before scheduling tenant deletion', async () => {
    const update = jest.fn();
    const service = new PlatformService({
      organization: { findUnique: jest.fn().mockResolvedValue({ id: 'org-1', slug: 'northstar-labs' }), update },
      session: {},
      auditLog: {},
      $transaction: jest.fn(),
    } as never);
    await expect(
      service.retire(
        'org-1',
        { confirmation: 'wrong-company', reason: 'Customer requested account termination' },
        'operator@example.test',
      ),
    ).rejects.toThrow('does not match');
    expect(update).not.toHaveBeenCalled();
  });
});
