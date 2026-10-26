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

  it('limits the platform tenant directory to safe control-plane metadata', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new PlatformService({ organization: { findMany } } as never);

    await service.list();

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          id: true,
          name: true,
          slug: true,
          status: true,
          subscriptions: expect.any(Object),
          _count: expect.any(Object),
        }),
      }),
    );
    const selection = findMany.mock.calls[0]![0].select;
    expect(selection).not.toHaveProperty('employees');
    expect(selection).not.toHaveProperty('users');
    expect(selection).not.toHaveProperty('documents');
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

  it('provisions the first tenant administrator as invited HR with organization scope', async () => {
    process.env.NODE_ENV = 'test';
    const tx = {
      organization: { create: jest.fn().mockResolvedValue({ id: 'org-1', name: 'Acme', slug: 'acme' }) },
      department: {
        create: jest
          .fn()
          .mockResolvedValueOnce({ id: 'people', name: 'People Operations' })
          .mockResolvedValueOnce({ id: 'general', name: 'General' }),
      },
      user: { create: jest.fn().mockResolvedValue({ id: 'user-1', email: 'owner@acme.test', status: 'INVITED' }) },
      employee: {
        create: jest.fn().mockResolvedValue({
          id: 'employee-1',
          organizationId: 'org-1',
          status: 'PREBOARDING',
          departmentId: 'people',
          teamId: null,
          department: { name: 'People Operations' },
          team: null,
        }),
      },
      employeeWorkforceFact: { create: jest.fn() },
      roleAssignment: { create: jest.fn() },
      invitation: { create: jest.fn().mockResolvedValue({ id: 'invite-1', status: 'PENDING' }) },
      subscription: { create: jest.fn().mockResolvedValue({ id: 'subscription-1', plan: 'TEAM' }) },
      emailOutbox: { create: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const service = new PlatformService({
      organization: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);

    const result = await service.create({
      name: 'Acme',
      slug: 'acme',
      plan: 'TEAM',
      adminEmail: 'owner@acme.test',
      adminFirstName: 'Ava',
      adminLastName: 'Singh',
      adminJobTitle: 'People Lead',
    });

    expect(tx.user.create).toHaveBeenCalledWith({
      data: { organizationId: 'org-1', email: 'owner@acme.test', status: 'INVITED' },
    });
    expect(tx.employee.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'PREBOARDING', userId: 'user-1' }) }),
    );
    expect(tx.roleAssignment.create).toHaveBeenNthCalledWith(1, {
      data: { organizationId: 'org-1', userId: 'user-1', role: 'EMPLOYEE', scope: 'SELF' },
    });
    expect(tx.roleAssignment.create).toHaveBeenNthCalledWith(2, {
      data: { organizationId: 'org-1', userId: 'user-1', role: 'HR', scope: 'ORGANIZATION' },
    });
    expect(tx.invitation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ role: 'HR', scope: 'ORGANIZATION' }),
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'INITIAL_ADMIN_PROVISIONED', resourceId: 'user-1' }),
    });
    expect(result.invitation).toEqual(expect.objectContaining({ status: 'PENDING', delivery: 'QUEUED' }));
  });
});
