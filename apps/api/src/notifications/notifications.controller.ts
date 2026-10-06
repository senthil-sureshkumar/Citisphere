import { Controller, Get, Param, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { NotificationsService } from './notifications.service';
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}
  @Get() list(@Req() request: Request) {
    return this.notifications.list(request.auth!);
  }
  @Patch('read-all') readAll(@Req() request: Request) {
    return this.notifications.readAll(request.auth!);
  }
  @Patch(':id/read') read(@Req() request: Request, @Param('id') id: string) {
    return this.notifications.read(request.auth!, id);
  }
}
