import { isSerializationConflict } from './prisma-errors';

describe('isSerializationConflict', () => {
  it('recognizes the statement-time Prisma code', () => {
    expect(isSerializationConflict({ code: 'P2034' })).toBe(true);
  });

  it('recognizes the commit-time driver adapter error', () => {
    expect(isSerializationConflict({ cause: { kind: 'TransactionWriteConflict', originalCode: '40001' } })).toBe(true);
    expect(isSerializationConflict({ cause: { originalCode: '40001' } })).toBe(true);
  });

  it('does not treat other failures as retryable conflicts', () => {
    expect(isSerializationConflict({ code: 'P2002' })).toBe(false);
    expect(isSerializationConflict(new Error('boom'))).toBe(false);
    expect(isSerializationConflict(null)).toBe(false);
  });
});
