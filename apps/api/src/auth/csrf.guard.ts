import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { isProductionLike } from '../runtime-environment';

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !isProductionLike()) return true;
    const origin = request.get('origin');
    const allowed = (process.env.WEB_ORIGIN ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (!origin || !allowed.includes(origin)) throw new ForbiddenException('Request origin is not allowed');
    return true;
  }
}
