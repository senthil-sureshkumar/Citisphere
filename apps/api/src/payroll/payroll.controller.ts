import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { CreatePayrollRunDto, EstimatePayrollDto, UpdatePayrollStatusDto } from './payroll.dto';
import { PayrollService } from './payroll.service';

@Controller('payroll')
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}
  @Get('me') me(@Req() request: Request) {
    return this.payroll.me(request.auth!);
  }
  @Roles(RoleCode.HR, RoleCode.EXECUTIVE) @Get('runs') runs(@Req() request: Request) {
    return this.payroll.runs(request.auth!);
  }
  @Roles(RoleCode.HR, RoleCode.EXECUTIVE) @Get('runs/:id') run(@Req() request: Request, @Param('id') id: string) {
    return this.payroll.run(request.auth!, id);
  }
  @Roles(RoleCode.HR) @Post('estimate') estimate(@Req() request: Request, @Body() input: EstimatePayrollDto) {
    return this.payroll.estimate(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Post('runs') create(@Req() request: Request, @Body() input: CreatePayrollRunDto) {
    return this.payroll.create(request.auth!, input);
  }
  @Roles(RoleCode.HR, RoleCode.EXECUTIVE) @Patch('runs/:id/status') updateStatus(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdatePayrollStatusDto,
  ) {
    return this.payroll.updateStatus(request.auth!, id, input);
  }
}
