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

  it('does not requeue an already-sent message whose sensitive payload may be redacted', async () => {
    const update = jest.fn();
    const service = new EmailOperationsService({
      emailOutbox: { findFirst: jest.fn().mockResolvedValue({ id: 'email-1', status: 'SENT' }), update },
    } as never);
    await expect(service.retry({ organizationId: 'org-a' } as never, 'email-1')).rejects.toThrow(
      'Only a failed or waiting email can be retried',
    );
    expect(update).not.toHaveBeenCalled();
  });
});
