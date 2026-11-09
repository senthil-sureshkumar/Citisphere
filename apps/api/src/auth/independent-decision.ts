import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import type { AuthContext } from './auth.types';

type RoleClient = Pick<Prisma.TransactionClient, 'roleAssignment'>;

const activeHr = (organizationId: string) => ({
  organizationId,
  role: 'HR' as const,
  scope: 'ORGANIZATION' as const,
  user: {
    status: 'ACTIVE' as const,
    employee: { is: { status: { in: ['ACTIVE' as const, 'LEAVE_OF_ABSENCE' as const] } } },
  },
});

/**
 * Nobody decides their own HR request while another HR can. A sole-HR tenant has no independent
 * decider, so it stays able to operate; the audit log still shows who decided for whom.
 */
export async function assertIndependentDecision(
  client: RoleClient,
  auth: AuthContext,
  subjectEmployeeId: string,
  action: string,
) {
  if (subjectEmployeeId !== auth.employeeId) return;
  const otherHr = await client.roleAssignment.count({
    where: { ...activeHr(auth.organizationId), userId: { not: auth.userId } },
  });
  if (otherHr > 0)
    throw new ForbiddenException(`${action} about yourself requires another HR colleague to make the decision`);
}

/** The tenant must keep one activated HR who can actually sign in after this user loses HR access. */
export async function assertHrContinuity(client: RoleClient, organizationId: string, leavingUserId: string) {
  const leavingIsHr = await client.roleAssignment.count({
    where: { organizationId, userId: leavingUserId, role: 'HR', scope: 'ORGANIZATION' },
  });
  if (!leavingIsHr) return;
  const remaining = await client.roleAssignment.count({
    where: { ...activeHr(organizationId), userId: { not: leavingUserId } },
  });
  if (remaining === 0)
    throw new ConflictException('Assign another activated organization HR before removing the last HR access');
}
