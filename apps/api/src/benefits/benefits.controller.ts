import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RoleCode } from '../generated/prisma/enums';
import { Roles } from '../common/roles.decorator';
import { BenefitsService } from './benefits.service';
import { CreateBenefitPlanDto, EnrollBenefitDto, UpdateBenefitPlanDto } from './benefits.dto';

@Controller('benefits')
export class BenefitsController {
  constructor(private readonly benefits: BenefitsService) {}
  @Get() list(@Req() request: Request) {
    return this.benefits.list(request.auth!);
  }
  @Roles(RoleCode.HR) @Post() create(@Req() request: Request, @Body() input: CreateBenefitPlanDto) {
    return this.benefits.create(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch(':id') update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateBenefitPlanDto,
  ) {
    return this.benefits.update(request.auth!, id, input);
  }
  @Post('enrollments') enroll(@Req() request: Request, @Body() input: EnrollBenefitDto) {
    return this.benefits.enroll(request.auth!, input);
  }
}
