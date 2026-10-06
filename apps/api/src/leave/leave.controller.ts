import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateHolidayDto,
  CreateLeavePolicyDto,
  CreateLeaveRequestDto,
  DecideLeaveRequestDto,
  UpdateHolidayDto,
  UpdateLeavePolicyDto,
} from './leave.dto';
import { LeaveService } from './leave.service';

@Controller('leave')
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}
  @Get('balances') balances(@Req() request: Request) {
    return this.leave.balances(request.auth!);
  }
  @Get('policies') policies(@Req() request: Request) {
    return this.leave.policies(request.auth!);
  }
  @Post('policies') createPolicy(@Req() request: Request, @Body() input: CreateLeavePolicyDto) {
    return this.leave.createPolicy(request.auth!, input);
  }
  @Patch('policies/:id') updatePolicy(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateLeavePolicyDto,
  ) {
    return this.leave.updatePolicy(request.auth!, id, input);
  }
  @Delete('policies/:id') deletePolicy(@Req() request: Request, @Param('id') id: string) {
    return this.leave.deletePolicy(request.auth!, id);
  }
  @Get('holidays') holidays(@Req() request: Request, @Query('year') year?: string) {
    return this.leave.holidays(request.auth!, year);
  }
  @Post('holidays') createHoliday(@Req() request: Request, @Body() input: CreateHolidayDto) {
    return this.leave.createHoliday(request.auth!, input);
  }
  @Patch('holidays/:id') updateHoliday(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateHolidayDto,
  ) {
    return this.leave.updateHoliday(request.auth!, id, input);
  }
  @Delete('holidays/:id') deleteHoliday(@Req() request: Request, @Param('id') id: string) {
    return this.leave.deleteHoliday(request.auth!, id);
  }
  @Get('requests') list(@Req() request: Request, @Query('scope') scope?: string) {
    return this.leave.list(request.auth!, scope);
  }
  @Post('requests') create(@Req() request: Request, @Body() input: CreateLeaveRequestDto) {
    return this.leave.create(request.auth!, input);
  }
  @Patch('requests/:id/decision') decide(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: DecideLeaveRequestDto,
  ) {
    return this.leave.decide(request.auth!, id, input);
  }
  @Patch('requests/:id/cancel') cancel(@Req() request: Request, @Param('id') id: string) {
    return this.leave.cancel(request.auth!, id);
  }
}
