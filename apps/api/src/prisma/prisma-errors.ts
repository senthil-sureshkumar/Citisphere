type ErrorShape = {
  code?: unknown;
  cause?: { kind?: unknown; originalCode?: unknown };
};

/**
 * True when a Serializable transaction lost a conflict and may simply be retried by the caller.
 *
 * With the pg driver adapter the failure has two shapes: Prisma's `P2034` when it surfaces during a
 * statement, and a raw `DriverAdapterError` (SQLSTATE 40001) when it surfaces at COMMIT.
 */
export function isSerializationConflict(error: unknown) {
  if (typeof error !== 'object' || error === null) return false;
  const { code, cause } = error as ErrorShape;
  return code === 'P2034' || cause?.kind === 'TransactionWriteConflict' || cause?.originalCode === '40001';
}
