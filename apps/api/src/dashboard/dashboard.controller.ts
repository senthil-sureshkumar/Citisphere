import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { DashboardService } from './dashboard.service';
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get() summary(@Req() request: Request) {
    return this.dashboard.summary(request.auth!);
  }
  @Get('work-items') workItems(@Req() request: Request) {
    return this.dashboard.workItems(request.auth!);
  }
}
