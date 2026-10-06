import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../common/public.decorator';
import { SubscriptionsService } from './subscriptions.service';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}
  @Public() @Get('plans') plans() {
    return this.subscriptions.plans();
  }
  @Get('current') current(@Req() request: Request) {
    return this.subscriptions.current(request.auth!);
  }
}
