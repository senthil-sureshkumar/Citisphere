import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { CompareScenarioDto, CreateScenarioDto, UpdateScenarioDto } from './scenarios.dto';
import { ScenariosService } from './scenarios.service';

@Controller('scenarios')
@Roles(RoleCode.HR, RoleCode.EXECUTIVE)
export class ScenariosController {
  constructor(private readonly scenarios: ScenariosService) {}

  @Get('options') options(@Req() request: Request) {
    return this.scenarios.options(request.auth!);
  }

  @Get() list(@Req() request: Request) {
    return this.scenarios.list(request.auth!);
  }

  @Post() create(@Req() request: Request, @Body() input: CreateScenarioDto) {
    return this.scenarios.create(request.auth!, input);
  }

  @Get(':id') view(@Req() request: Request, @Param('id') id: string) {
    return this.scenarios.view(request.auth!, id);
  }

  @Patch(':id') update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateScenarioDto,
  ) {
    return this.scenarios.update(request.auth!, id, input);
  }

  @Get(':id/compare') compare(
    @Req() request: Request,
    @Param('id') id: string,
    @Query() input: CompareScenarioDto,
  ) {
    return this.scenarios.compare(request.auth!, id, input.againstId);
  }
}
