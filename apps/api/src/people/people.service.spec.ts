import { ForbiddenException } from '@nestjs/common';
import { PeopleService } from './people.service';

describe('PeopleService authorization', () => {
  const employeeAuth = {
    organizationId: 'org-a', userId: 'user-a', employeeId: 'employee-a',
    roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
  } as never;

  it('combines the requested employee id with the caller scope', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new PeopleService({ employee: { findFirst } } as never);
    await expect(service.detail(employeeAuth, 'employee-b')).rejects.toThrow('outside your scope');
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { AND: [{ organizationId: 'org-a', id: 'employee-a' }, { id: 'employee-b' }] },
    }));
  });

  it('prevents employees changing another employee private contacts', async () => {
    const service = new PeopleService({} as never);
    await expect(service.updateContact(employeeAuth, 'employee-b', { reason: 'test' })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
