import { Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { EmailOperationsService } from './email-operations.service';

@Controller('email-delivery')
@Roles(RoleCode.HR)
export class EmailOperationsController {
  constructor(private readonly email: EmailOperationsService) {}
  @Get('summary') summary(@Req() request: Request) {
    return this.email.summary(request.auth!);
  }
  @Post(':id/retry') retry(@Req() request: Request, @Param('id') id: string) {
    return this.email.retry(request.auth!, id);
  }
}
