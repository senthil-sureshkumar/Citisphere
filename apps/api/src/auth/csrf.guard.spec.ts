import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { CsrfGuard } from './csrf.guard';

function context(method: string, origin?: string) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ method, get: (name: string) => (name === 'origin' ? origin : undefined) }),
    }),
  } as unknown as ExecutionContext;
}

describe('CsrfGuard', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('rejects a production mutation without an approved origin', () => {
    process.env.NODE_ENV = 'production';
    process.env.WEB_ORIGIN = 'https://people.example.test';
    expect(() => new CsrfGuard().canActivate(context('POST'))).toThrow(ForbiddenException);
    expect(() => new CsrfGuard().canActivate(context('POST', 'https://attacker.example'))).toThrow(ForbiddenException);
  });

  it('allows an approved production origin and safe reads', () => {
    process.env.NODE_ENV = 'production';
    process.env.WEB_ORIGIN = 'https://people.example.test';
    expect(new CsrfGuard().canActivate(context('PATCH', 'https://people.example.test'))).toBe(true);
    expect(new CsrfGuard().canActivate(context('GET'))).toBe(true);
  });
});
