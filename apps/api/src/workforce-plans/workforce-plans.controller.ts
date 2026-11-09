import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import {
  ArchiveWorkforcePlanDto,
  CreateWorkforcePlanDto,
  UpdateWorkforcePlanDto,
  WorkforcePlanDecisionDto,
} from './workforce-plans.dto';
import { WorkforcePlansService } from './workforce-plans.service';

@Controller('workforce-plans')
@Roles(RoleCode.HR, RoleCode.EXECUTIVE)
export class WorkforcePlansController {
  constructor(private readonly plans: WorkforcePlansService) {}

  @Get('options') options(@Req() request: Request) {
    return this.plans.options(request.auth!);
  }

  @Get() list(@Req() request: Request) {
    return this.plans.list(request.auth!);
  }

  @Post() create(@Req() request: Request, @Body() input: CreateWorkforcePlanDto) {
    return this.plans.create(request.auth!, input);
  }

  @Get(':id') view(@Req() request: Request, @Param('id') id: string) {
    return this.plans.view(request.auth!, id);
  }

  @Get(':id/trace') trace(@Req() request: Request, @Param('id') id: string) {
    return this.plans.trace(request.auth!, id);
  }

  @Patch(':id') update(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateWorkforcePlanDto) {
    return this.plans.update(request.auth!, id, input);
  }

  @Post(':id/submit') submit(@Req() request: Request, @Param('id') id: string) {
    return this.plans.submit(request.auth!, id);
  }

  @Post(':id/approve') approve(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: WorkforcePlanDecisionDto,
  ) {
    return this.plans.approve(request.auth!, id, input.reason);
  }

  @Post(':id/reject') reject(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: WorkforcePlanDecisionDto,
  ) {
    return this.plans.reject(request.auth!, id, input.reason);
  }

  @Post(':id/archive') archive(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: ArchiveWorkforcePlanDto,
  ) {
    return this.plans.archive(request.auth!, id, input.reason);
  }
}
