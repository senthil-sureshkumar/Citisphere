import { BadRequestException } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.types';
import { WorkforceService } from './workforce.service';

const auth: AuthContext = {
  sessionId: 'session', userId: 'user', organizationId: 'org', organizationSlug: 'northstar-labs',
  employeeId: 'employee', departmentId: 'engineering', displayName: 'Olivia Carter', email: 'olivia@northstar.local',
  roles: [{ role: 'EMPLOYEE', scope: 'SELF', departmentId: null }],
};

describe('WorkforceService attendance', () => {
  it('prevents a second check-in on the same work date', async () => {
    const service = new WorkforceService({ attendanceEntry: { findUnique: jest.fn().mockResolvedValue({ id: 'existing' }) } } as never, {} as never);
    await expect(service.checkIn(auth, {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires check-in before check-out', async () => {
    const service = new WorkforceService({ attendanceEntry: { findUnique: jest.fn().mockResolvedValue(null) } } as never, {} as never);
    await expect(service.checkOut(auth, {})).rejects.toThrow('Check in before checking out');
  });
});
