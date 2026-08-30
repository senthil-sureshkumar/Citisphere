import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CreateLeaveRequestDto, DecideLeaveRequestDto } from './leave.dto';
import { LeaveService } from './leave.service';

@Controller('leave')
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}
  @Get('balances') balances(@Req() request: Request) { return this.leave.balances(request.auth!); }
  @Get('requests') list(@Req() request: Request) { return this.leave.list(request.auth!); }
  @Post('requests') create(@Req() request: Request, @Body() input: CreateLeaveRequestDto) { return this.leave.create(request.auth!, input); }
  @Patch('requests/:id/decision') decide(@Req() request: Request, @Param('id') id: string, @Body() input: DecideLeaveRequestDto) { return this.leave.decide(request.auth!, id, input); }
}

