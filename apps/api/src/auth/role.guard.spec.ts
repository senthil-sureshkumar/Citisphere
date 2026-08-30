import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleGuard } from './role.guard';

function context(roles: string[]) {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ auth: { roles: roles.map((role) => ({ role })) } }) }),
  } as unknown as ExecutionContext;
}

describe('RoleGuard', () => {
  it('allows a required role', () => {
    const reflector = { getAllAndOverride: () => ['HR'] } as unknown as Reflector;
    expect(new RoleGuard(reflector).canActivate(context(['HR']))).toBe(true);
  });

  it('denies a missing role', () => {
    const reflector = { getAllAndOverride: () => ['HR'] } as unknown as Reflector;
    expect(() => new RoleGuard(reflector).canActivate(context(['EMPLOYEE']))).toThrow(ForbiddenException);
  });
});

