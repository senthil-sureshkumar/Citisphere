import { EmailOperationsService } from './email-operations.service';

describe('EmailOperationsService', () => {
  it('reads delivery records only from the authenticated organization', async () => {
    const groupBy = jest.fn().mockResolvedValue([]);
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new EmailOperationsService({ emailOutbox: { groupBy, findMany } } as never);
    await service.summary({ organizationId: 'org-a' } as never);
    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a' } }));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a' } }));
  });
});
