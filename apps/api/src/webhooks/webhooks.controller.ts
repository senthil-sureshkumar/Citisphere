import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { CreateWebhookDto, UpdateWebhookDto } from './webhooks.dto';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}
  @Roles(RoleCode.HR) @Get() list(@Req() request: Request) {
    return this.webhooks.list(request.auth!);
  }
  @Roles(RoleCode.HR) @Get('events') events() {
    return this.webhooks.events();
  }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateWebhookDto) {
    return this.webhooks.create(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch(':id') update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateWebhookDto,
  ) {
    return this.webhooks.update(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Post(':id/test') test(@Req() request: Request, @Param('id') id: string) {
    return this.webhooks.test(request.auth!, id);
  }
  @Roles(RoleCode.HR) @Delete(':id') remove(@Req() request: Request, @Param('id') id: string) {
    return this.webhooks.remove(request.auth!, id);
  }
}
