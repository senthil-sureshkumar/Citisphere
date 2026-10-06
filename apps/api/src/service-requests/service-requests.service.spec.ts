import { ServiceRequestsService } from './service-requests.service';

describe('ServiceRequestsService', () => {
  it('limits an employee to requests from their tenant and user account', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new ServiceRequestsService({ serviceRequest: { findMany } } as never);
    await service.list({
      organizationId: 'org-a',
      userId: 'user-a',
      roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
    } as never);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', requesterUserId: 'user-a' } }),
    );
  });

  it('allows HR to see only organization-scoped requests', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new ServiceRequestsService({ serviceRequest: { findMany } } as never);
    await service.list({
      organizationId: 'org-a',
      userId: 'hr-a',
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as never);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-a' } }));
  });
});
