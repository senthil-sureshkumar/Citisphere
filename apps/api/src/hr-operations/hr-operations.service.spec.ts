import type { AuthContext } from '../auth/auth.types';
import { HrOperationsService } from './hr-operations.service';

const employeeAuth: AuthContext = {
  sessionId: 'session',
  userId: 'user-a',
  organizationId: 'org-a',
  organizationSlug: 'nexus',
  employeeId: 'employee-a',
  departmentId: 'dept-a',
  displayName: 'Olivia Carter',
  email: 'olivia@nexus.local',
  roles: [],
};
const hrAuth: AuthContext = {
  ...employeeAuth,
  userId: 'hr-user',
  employeeId: 'hr-employee',
  roles: [{ role: 'HR', scope: 'ORGANIZATION', departmentId: null }],
};

describe('HrOperationsService workflow integrity', () => {
  it('always applies company and employee scope to employee asset access', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new HrOperationsService({ companyAsset: { findMany } } as never);
    await service.assets(employeeAuth);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-a', employeeId: 'employee-a' } }),
    );
  });

  it('refuses to assign an asset to an employee in another company', async () => {
    const update = jest.fn();
    const service = new HrOperationsService({
      companyAsset: { findFirst: jest.fn().mockResolvedValue({ id: 'asset-a', status: 'AVAILABLE' }), update },
      employee: { findFirst: jest.fn().mockResolvedValue(null) },
    } as never);
    await expect(service.assignAsset(hrAuth, 'asset-a', { employeeId: 'foreign-employee' })).rejects.toThrow(
      'Employee not found',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('prevents duplicate expense decisions from producing a second state change', async () => {
    const tx = {
      expenseClaim: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'expense-a', status: 'SUBMITTED', employee: { managerId: null, userId: null } }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const service = new HrOperationsService({
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await expect(service.decideExpense(hrAuth, 'expense-a', { status: 'APPROVED', note: 'Verified' })).rejects.toThrow(
      'already been decided',
    );
  });

  it('does not expose an expense from another company during a decision', async () => {
    const updateMany = jest.fn();
    const tx = { expenseClaim: { findFirst: jest.fn().mockResolvedValue(null), updateMany } };
    const service = new HrOperationsService({
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    } as never);
    await expect(
      service.decideExpense(hrAuth, 'foreign-expense', { status: 'REJECTED', note: 'Invalid' }),
    ).rejects.toThrow('not found');
    expect(tx.expenseClaim.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign-expense', organizationId: 'org-a' } }),
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});
