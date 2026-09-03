import { ForbiddenException } from '@nestjs/common';
import { PeopleService } from './people.service';

describe('PeopleService authorization', () => {
  const employeeAuthData = {
    organizationId: 'org-a', userId: 'user-a', employeeId: 'employee-a',
    roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
  };
  const employeeAuth = employeeAuthData as never;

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

  it('prevents employees from reading company invitation activity', async () => {
    const service = new PeopleService({} as never);
    await expect(service.listInvitations(employeeAuth)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects unsafe role and scope combinations before creating accounts', async () => {
    const service = new PeopleService({} as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    await expect(service.createInvitation(hrAuth, {
      email: 'person@example.test', firstName: 'Ava', lastName: 'Thomas', employeeNumber: 'EMP-104',
      jobTitle: 'Designer', departmentId: 'department-a', roleCode: 'EMPLOYEE', scopeType: 'ORGANIZATION',
    })).rejects.toThrow('Employee access must use self scope');
  });

  it('validates CSV structure before importing employees', async () => {
    const service = new PeopleService({} as never);
    const hrAuth = { ...employeeAuthData, roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }] } as never;
    await expect(service.importInvitations(hrAuth, 'email,firstName\nava@example.test,Ava')).rejects.toThrow('CSV headers must include');
  });
});
