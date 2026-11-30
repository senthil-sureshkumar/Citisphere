import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { AssignShiftDto, CreateShiftDto, UpdateShiftDto } from './shifts.dto';
import { ShiftsService } from './shifts.service';

@Controller('attendance')
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}
  @Get('my-shift') mine(@Req() request: Request) {
    return this.shifts.mine(request.auth!);
  }
  @Roles(RoleCode.HR) @Get('shifts') list(@Req() request: Request) {
    return this.shifts.list(request.auth!);
  }
  @Roles(RoleCode.HR) @Post('shifts') create(@Req() request: Request, @Body() input: CreateShiftDto) {
    return this.shifts.create(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Put('shift-assignments') assign(@Req() request: Request, @Body() input: AssignShiftDto) {
    return this.shifts.assign(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch('shifts/:id') update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateShiftDto,
  ) {
    return this.shifts.update(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Delete('shifts/:id') remove(@Req() request: Request, @Param('id') id: string) {
    return this.shifts.remove(request.auth!, id);
  }
}
