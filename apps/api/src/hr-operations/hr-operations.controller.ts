import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  AssignAssetDto,
  CreateAssetDto,
  CreateExpenseDto,
  DecideExpenseDto,
  ReturnAssetDto,
} from './hr-operations.dto';
import { HrOperationsService } from './hr-operations.service';

@Controller('hr-operations')
export class HrOperationsController {
  constructor(private readonly operations: HrOperationsService) {}
  @Get('assets') assets(@Req() request: Request, @Query('scope') scope?: string) {
    return this.operations.assets(request.auth!, scope);
  }
  @Post('assets') createAsset(@Req() request: Request, @Body() input: CreateAssetDto) {
    return this.operations.createAsset(request.auth!, input);
  }
  @Patch('assets/:id/assign') assignAsset(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: AssignAssetDto,
  ) {
    return this.operations.assignAsset(request.auth!, id, input);
  }
  @Patch('assets/:id/return') returnAsset(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: ReturnAssetDto,
  ) {
    return this.operations.returnAsset(request.auth!, id, input);
  }
  @Get('expenses') expenses(@Req() request: Request, @Query('scope') scope?: string) {
    return this.operations.expenses(request.auth!, scope);
  }
  @Post('expenses') createExpense(@Req() request: Request, @Body() input: CreateExpenseDto) {
    return this.operations.createExpense(request.auth!, input);
  }
  @Patch('expenses/:id/decision') decideExpense(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: DecideExpenseDto,
  ) {
    return this.operations.decideExpense(request.auth!, id, input);
  }
  @Patch('expenses/:id/paid') markExpensePaid(@Req() request: Request, @Param('id') id: string) {
    return this.operations.markExpensePaid(request.auth!, id);
  }
}
