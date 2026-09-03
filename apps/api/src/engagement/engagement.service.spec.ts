import { EngagementService } from './engagement.service';

describe('EngagementService', () => {
  const auth = { organizationId: 'org-a', userId: 'user-a', roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
  it('withholds analytics below the anonymity threshold', async () => {
    const prisma = { engagementPulse: { findFirst: jest.fn().mockResolvedValue({ id: 'pulse', minimumResponses: 3, responses: [{ score: 5, comment: 'Good' }, { score: 4, comment: null }] }) } };
    const service = new EngagementService(prisma as never, { get: jest.fn().mockReturnValue('secret') } as never);
    await expect(service.analytics(auth, 'pulse')).resolves.toMatchObject({ available: false, responseCount: 2, minimumResponses: 3 });
    expect(prisma.engagementPulse.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'pulse', organizationId: 'org-a' } }));
  });

  it('returns aggregates after the threshold without respondent identities', async () => {
    const prisma = { engagementPulse: { findFirst: jest.fn().mockResolvedValue({ id: 'pulse', minimumResponses: 3, responses: [{ score: 5, comment: 'A' }, { score: 4, comment: 'B' }, { score: 3, comment: 'C' }] }) } };
    const service = new EngagementService(prisma as never, { get: jest.fn().mockReturnValue('secret') } as never);
    const result = await service.analytics(auth, 'pulse');
    expect(result).toMatchObject({ available: true, responseCount: 3, average: 4, comments: [] });
    expect(result).not.toHaveProperty('responses');
  });
});
