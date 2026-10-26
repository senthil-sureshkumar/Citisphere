import { UnauthorizedException } from '@nestjs/common';
import { SessionGuard } from './session.guard';

describe('SessionGuard employment access', () => {
  const context = (request: Record<string, unknown>) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    }) as never;

  it('rejects an existing session after the linked employee has been offboarded', async () => {
    const guard = new SessionGuard(
      { getAllAndOverride: jest.fn().mockReturnValue(false) } as never,
      {
        session: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'session-1',
            userId: 'user-1',
            organizationId: 'org-1',
            expiresAt: new Date(Date.now() + 60_000),
            lastSeenAt: new Date(),
            organization: { slug: 'northstar', status: 'ACTIVE' },
            user: {
              email: 'former@example.test',
              status: 'ACTIVE',
              employee: {
                id: 'employee-1',
                firstName: 'Ava',
                lastName: 'Rao',
                departmentId: null,
                status: 'OFFBOARDED',
              },
              assignments: [],
            },
          }),
        },
      } as never,
    );

    await expect(
      guard.canActivate(context({ cookies: { citisphere_session: 'session-token' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('continues to accept active employment and leave-of-absence sessions', async () => {
    const request: Record<string, unknown> = { cookies: { citisphere_session: 'session-token' } };
    const guard = new SessionGuard(
      { getAllAndOverride: jest.fn().mockReturnValue(false) } as never,
      {
        session: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'session-1',
            userId: 'user-1',
            organizationId: 'org-1',
            expiresAt: new Date(Date.now() + 60_000),
            lastSeenAt: new Date(),
            organization: { slug: 'northstar', status: 'ACTIVE' },
            user: {
              email: 'employee@example.test',
              status: 'ACTIVE',
              employee: {
                id: 'employee-1',
                firstName: 'Ava',
                lastName: 'Rao',
                departmentId: 'department-1',
                status: 'LEAVE_OF_ABSENCE',
              },
              assignments: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
            },
          }),
          update: jest.fn(),
        },
      } as never,
    );

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.auth).toEqual(expect.objectContaining({ employeeId: 'employee-1', organizationId: 'org-1' }));
  });
});
