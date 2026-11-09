import { EngagementService } from './engagement.service';

describe('EngagementService', () => {
  const baseAuth = {
    organizationId: 'org-a',
    userId: 'user-a',
    employeeId: 'employee-a',
    departmentId: 'department-a',
    roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
  };
  const serviceFor = (prisma: object) =>
    new EngagementService(prisma as never, { get: jest.fn().mockReturnValue('secret') } as never);

  it('withholds analytics below the anonymity threshold', async () => {
    const prisma = {
      engagementPulse: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pulse',
          status: 'CLOSED',
          minimumResponses: 3,
          responses: [
            { score: 5, comment: 'Good' },
            { score: 4, comment: null },
          ],
        }),
      },
    };
    await expect(serviceFor(prisma).analytics(baseAuth as never, 'pulse')).resolves.toMatchObject({
      available: false,
      responseCount: 2,
      minimumResponses: 3,
    });
    expect(prisma.engagementPulse.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'pulse', organizationId: 'org-a' } }),
    );
  });

  it('returns aggregates after the threshold without respondent identities', async () => {
    const prisma = {
      engagementPulse: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pulse',
          status: 'CLOSED',
          minimumResponses: 3,
          responses: [
            { score: 5, comment: 'A' },
            { score: 4, comment: 'B' },
            { score: 3, comment: 'C' },
          ],
        }),
      },
    };
    const result = await serviceFor(prisma).analytics(baseAuth as never, 'pulse');
    expect(result).toMatchObject({ available: true, responseCount: 3, average: 4, comments: [] });
    expect(result).not.toHaveProperty('responses');
  });

  it('denies employees access to engagement analytics', async () => {
    const prisma = { engagementPulse: { findFirst: jest.fn() } };
    const employee = {
      ...baseAuth,
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never;
    await expect(serviceFor(prisma).analytics(employee, 'pulse')).rejects.toThrow(
      'No supported organizational scope is assigned',
    );
    expect(prisma.engagementPulse.findFirst).not.toHaveBeenCalled();
  });

  it('returns an employee submitted state without exposing response counts', async () => {
    const prisma = {
      engagementPulse: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'pulse',
            organizationId: 'org-a',
            status: 'OPEN',
            _count: { responses: 12 },
          },
        ]),
      },
      engagementResponse: { findMany: jest.fn().mockResolvedValue([{ pulseId: 'pulse' }]) },
    };
    const employee = {
      ...baseAuth,
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never;

    const result = await serviceFor(prisma).list(employee);

    expect(result).toEqual([
      expect.objectContaining({ id: 'pulse', organizationId: 'org-a', status: 'OPEN', responded: true }),
    ]);
    expect(result[0]).not.toHaveProperty('_count');
  });

  it.each([
    ['HR', [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }]],
    ['organization executive', [{ role: 'EXECUTIVE', scope: 'ORGANIZATION', departmentId: null }]],
  ])('preserves organization-wide analytics for %s', async (_label, roles) => {
    const prisma = {
      engagementPulse: {
        findFirst: jest.fn().mockResolvedValue({ id: 'pulse', minimumResponses: 3, responses: [] }),
      },
    };
    await serviceFor(prisma).analytics({ ...baseAuth, roles } as never, 'pulse');
    expect(prisma.engagementPulse.findFirst).toHaveBeenCalledWith({
      where: { id: 'pulse', organizationId: 'org-a' },
      include: { responses: { where: undefined, select: { score: true, comment: true } } },
    });
  });

  it('filters department executive analytics at the database query', async () => {
    const prisma = {
      engagementPulse: {
        findFirst: jest.fn().mockResolvedValue({ id: 'pulse', minimumResponses: 3, responses: [] }),
      },
    };
    const departmentExecutive = {
      ...baseAuth,
      roles: [{ role: 'EXECUTIVE', scope: 'DEPARTMENT', departmentId: 'department-a' }],
    } as never;
    await serviceFor(prisma).analytics(departmentExecutive, 'pulse');
    expect(prisma.engagementPulse.findFirst).toHaveBeenCalledWith({
      where: { id: 'pulse', organizationId: 'org-a' },
      include: {
        responses: { where: { departmentId: 'department-a' }, select: { score: true, comment: true } },
      },
    });
  });

  it('records response department from the authenticated employee context', async () => {
    const prisma = {
      engagementPulse: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pulse',
          organizationId: 'org-a',
          status: 'OPEN',
          opensAt: new Date(Date.now() - 60_000),
          closesAt: new Date(Date.now() + 60_000),
        }),
      },
      engagementResponse: { create: jest.fn().mockResolvedValue({}) },
    };
    await serviceFor(prisma).respond(baseAuth as never, 'pulse', { score: 5 } as never);
    expect(prisma.engagementResponse.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: 'org-a',
        pulseId: 'pulse',
        departmentId: 'department-a',
      }),
    });
  });

  it('does not return a pulse from another organization', async () => {
    const prisma = { engagementPulse: { findFirst: jest.fn().mockResolvedValue(null) } };
    await expect(serviceFor(prisma).analytics(baseAuth as never, 'foreign-pulse')).rejects.toThrow(
      'Engagement pulse not found',
    );
    expect(prisma.engagementPulse.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign-pulse', organizationId: 'org-a' } }),
    );
  });
});
