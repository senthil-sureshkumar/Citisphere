import type { AuthContext } from '../auth/auth.types';
import { LeaveService, weekdays } from './leave.service';

describe('leave workday calculation', () => {
  it('counts weekdays inclusively', () => {
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'))).toBe(5);
  });

  it('excludes Saturday and Sunday', () => {
    expect(weekdays(new Date('2026-09-04T00:00:00.000Z'), new Date('2026-09-07T00:00:00.000Z'))).toBe(2);
  });

  it('excludes configured company holidays', () => {
    const holidays = new Set(['2026-09-02']);
    expect(weekdays(new Date('2026-08-31T00:00:00.000Z'), new Date('2026-09-04T00:00:00.000Z'), holidays)).toBe(4);
  });
});

describe('leave request visibility', () => {
  it('keeps an HR user in personal scope when mine is requested', () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new LeaveService({ leaveRequest: { findMany } } as never);
    const auth = {
      sessionId: 'session-1',
      userId: 'user-1',
      organizationId: 'organization-1',
      organizationSlug: 'northstar-labs',
      employeeId: 'employee-1',
      departmentId: 'people-operations',
      displayName: 'Maya Bennett',
      email: 'maya@northstar.local',
      roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
    } as AuthContext;

    service.list(auth, 'mine');

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'organization-1', employeeId: 'employee-1' },
    }));
  });
});
