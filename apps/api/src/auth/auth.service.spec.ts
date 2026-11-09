jest.mock('argon2', () => ({ hash: jest.fn(), verify: jest.fn().mockResolvedValue(true) }));

import { AuthService } from './auth.service';

describe('AuthService OTP security', () => {
  it('persists only a purpose-bound OTP hash in the challenge and excludes the code from audit metadata', async () => {
    const challengeCreate = jest.fn().mockImplementation(({ data }) => ({ id: 'otp-1', ...data }));
    const emailCreate = jest.fn().mockResolvedValue({ id: 'email-1' });
    const auditCreate = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const transactionClient = {
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: challengeCreate,
      },
      emailOutbox: { create: emailCreate },
      auditLog: { create: auditCreate },
    };
    const prisma = {
      organization: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'org-1', name: 'Northstar Labs', slug: 'northstar', status: 'ACTIVE' }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          organizationId: 'org-1',
          email: 'employee@example.test',
          passwordHash: 'hash',
          status: 'ACTIVE',
          failedLoginAttempts: 0,
          lockedUntil: null,
          mfaEnabled: true,
          employee: { id: 'employee-1', firstName: 'Ari', lastName: 'Shah', status: 'ACTIVE' },
          assignments: [],
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue(null),
        aggregate: jest.fn().mockResolvedValue({ _sum: { attempts: 0 } }),
      },
      $transaction: jest.fn((callback) => callback(transactionClient)),
    };

    const result = await new AuthService(prisma as never).login({
      organizationSlug: 'northstar',
      email: 'employee@example.test',
      password: 'correct-password',
    });

    expect(result).toEqual(expect.objectContaining({ mfaRequired: true, challengeToken: expect.any(String) }));
    const challengeData = challengeCreate.mock.calls[0]![0].data;
    const emailPayload = emailCreate.mock.calls[0]![0].data.payload;
    expect(emailPayload.code).toMatch(/^\d{6}$/);
    expect(challengeData).not.toHaveProperty('code');
    expect(challengeData.codeHash).not.toBe(emailPayload.code);
    expect(challengeData.purpose).toBe('LOGIN_VERIFICATION');
    expect(JSON.stringify(auditCreate.mock.calls)).not.toContain(emailPayload.code);
  });

  it('activates the invited user and linked preboarding employee in one audited transaction', async () => {
    const activatedEmployee = {
      id: 'employee-1',
      organizationId: 'org-1',
      status: 'ACTIVE',
      joinedAt: new Date('2026-01-01T00:00:00.000Z'),
      departmentId: 'department-1',
      teamId: null,
      department: { name: 'People Operations' },
      team: null,
    };
    const tx = {
      user: { update: jest.fn() },
      invitation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      employee: { update: jest.fn().mockResolvedValue(activatedEmployee) },
      employeeChange: { create: jest.fn().mockResolvedValue({ id: 'activation-change' }) },
      employeeWorkforceFact: { create: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const service = new AuthService({
      invitation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'invitation-1',
          organizationId: 'org-1',
          email: 'owner@example.test',
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 60_000),
          organization: { status: 'ACTIVE' },
        }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          email: 'owner@example.test',
          employee: {
            ...activatedEmployee,
            status: 'PREBOARDING',
          },
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);

    await service.activate({ token: 'invitation-token-value', password: 'strong-password-value' });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: expect.objectContaining({ status: 'ACTIVE', emailVerifiedAt: expect.any(Date) }),
    });
    expect(tx.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'employee-1' }, data: { status: 'ACTIVE' } }),
    );
    expect(tx.employeeWorkforceFact.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ active: true, source: 'INVITATION_ACTIVATION' }),
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'ACCOUNT_ACTIVATED', resourceId: 'user-1' }),
    });
  });

  it('activates the invited user but keeps a future starter in preboarding', async () => {
    const employeeUpdate = jest.fn();
    const tx = {
      user: { update: jest.fn() },
      invitation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      employee: { update: employeeUpdate },
      employeeChange: { create: jest.fn() },
      employeeWorkforceFact: { create: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const service = new AuthService({
      invitation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'invitation-1',
          organizationId: 'org-1',
          email: 'future@example.test',
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 60_000),
          organization: { status: 'ACTIVE' },
        }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          email: 'future@example.test',
          employee: {
            id: 'employee-1',
            organizationId: 'org-1',
            status: 'PREBOARDING',
            joinedAt: new Date('2999-01-01T00:00:00.000Z'),
          },
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    } as never);

    await service.activate({ token: 'invitation-token-value', password: 'strong-password-value' });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: expect.objectContaining({ status: 'ACTIVE', emailVerifiedAt: expect.any(Date) }),
    });
    expect(employeeUpdate).not.toHaveBeenCalled();
    expect(tx.employeeWorkforceFact.create).not.toHaveBeenCalled();
  });

  it('denies login to an offboarded employee even if the user record is still active', async () => {
    const sessionCreate = jest.fn();
    const service = new AuthService({
      organization: { findUnique: jest.fn().mockResolvedValue({ id: 'org-1', slug: 'northstar', status: 'ACTIVE' }) },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          email: 'former@example.test',
          passwordHash: 'hash',
          status: 'ACTIVE',
          failedLoginAttempts: 0,
          lockedUntil: null,
          mfaEnabled: false,
          employee: { id: 'employee-1', status: 'OFFBOARDED' },
          assignments: [],
        }),
        update: jest.fn(),
      },
      session: { create: sessionCreate },
    } as never);

    await expect(
      service.login({ organizationSlug: 'northstar', email: 'former@example.test', password: 'correct-password' }),
    ).rejects.toThrow('Invalid organization or credentials');
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('rejects invitation activation while the tenant is inactive', async () => {
    const transaction = jest.fn();
    const service = new AuthService({
      invitation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'invitation-1',
          organizationId: 'org-1',
          email: 'owner@example.test',
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 60_000),
          organization: { status: 'SUSPENDED' },
        }),
      },
      $transaction: transaction,
    } as never);

    await expect(
      service.activate({ token: 'invitation-token-value', password: 'strong-password-value' }),
    ).rejects.toThrow('Activation link is invalid or expired');
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('AuthService enumeration resistance', () => {
  const service = () => new AuthService({} as never);

  afterEach(() => jest.useRealTimers());

  it('gives a decoy challenge the same shape as a real one and the same cooldown, expiry and single use', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-09T10:00:00.000Z') });
    const prisma = {
      organization: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const decoyAuth = new AuthService(prisma as never);
    const requested = await decoyAuth.requestPasswordResetOtp({ organizationSlug: 'x', email: 'nobody@example.test' });
    expect(requested.challengeToken).toHaveLength(43);

    await expect(decoyAuth.resendPasswordResetOtp({ challengeToken: requested.challengeToken })).rejects.toMatchObject({
      status: 429,
    });

    jest.setSystemTime(new Date('2026-11-09T10:01:01.000Z'));
    const resent = await decoyAuth.resendPasswordResetOtp({ challengeToken: requested.challengeToken });
    expect(resent.challengeToken).toHaveLength(43);
    expect(resent.challengeToken).not.toBe(requested.challengeToken);

    await expect(decoyAuth.resendPasswordResetOtp({ challengeToken: requested.challengeToken })).rejects.toMatchObject({
      status: 401,
    });

    jest.setSystemTime(new Date('2026-11-09T10:12:00.000Z'));
    await expect(decoyAuth.resendPasswordResetOtp({ challengeToken: resent.challengeToken })).rejects.toMatchObject({
      status: 401,
    });
  });

  it('does not treat a forged token as a decoy', () => {
    const auth = service() as unknown as { resendDecoy(token: string): unknown };
    expect(auth.resendDecoy('x'.repeat(43))).toBeNull();
  });
});
