import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { RoleCode } from '../generated/prisma/enums';
import { REQUIRED_ROLES } from '../common/roles.decorator';

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<RoleCode[]>(REQUIRED_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const auth = context.switchToHttp().getRequest<Request>().auth;
    if (!auth || !auth.roles.some((entry) => required.includes(entry.role)))
      throw new ForbiddenException('Your role cannot perform this action');
    return true;
  }
}
