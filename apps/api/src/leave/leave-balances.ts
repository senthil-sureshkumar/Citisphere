import type { Prisma } from '../generated/prisma/client';

/**
 * Leave balances are one row per employee, policy and year. A new year starts from the policy's yearly allowance,
 * with no carry-over. Rows that already exist are left alone, so this is safe to call more than once.
 */
export async function ensureLeaveBalances(
  db: Prisma.TransactionClient,
  organizationId: string,
  employeeId: string,
  years: number[],
) {
  if (!years.length) return;
  const policies = await db.leavePolicy.findMany({
    where: { organizationId, active: true },
    select: { id: true, annualDays: true },
  });
  if (!policies.length) return;
  await db.leaveBalance.createMany({
    data: years.flatMap((year) =>
      policies.map((policy) => ({
        organizationId,
        employeeId,
        policyId: policy.id,
        year,
        entitled: policy.annualDays,
      })),
    ),
    skipDuplicates: true,
  });
}
