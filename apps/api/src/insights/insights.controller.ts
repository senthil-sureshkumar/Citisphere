import { Controller, Get, Query, Req, Res, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { WorkforceAnalyticsRangeDto } from './insights.dto';
import { InsightsService } from './insights.service';
import { WorkforceHistoryService } from './workforce-history.service';
import { WorkforceInsightsService } from './workforce-insights.service';

@Controller('insights')
@Roles(RoleCode.HR, RoleCode.EXECUTIVE)
export class InsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly history: WorkforceHistoryService,
    private readonly workforceInsights: WorkforceInsightsService,
  ) {}
  @Get('workforce') workforce(@Req() request: Request, @Query() range: WorkforceAnalyticsRangeDto) {
    return this.insights.summary(request.auth!, range);
  }
  @Get('summary') summary(@Req() request: Request, @Query() range: WorkforceAnalyticsRangeDto) {
    return this.insights.summary(request.auth!, range);
  }
  @Get('history/headcount') headcountHistory(@Req() request: Request, @Query() range: WorkforceAnalyticsRangeDto) {
    return this.history.headcount(request.auth!, range);
  }
  @Get('history/joins-exits') joinsExitsHistory(@Req() request: Request, @Query() range: WorkforceAnalyticsRangeDto) {
    return this.history.joinsExits(request.auth!, range);
  }
  @Get('history/movements') movementHistory(@Req() request: Request, @Query() range: WorkforceAnalyticsRangeDto) {
    return this.history.movements(request.auth!, range);
  }
  @Get('explainable') explainable(@Req() request: Request) {
    return this.workforceInsights.evaluateAndList(request.auth!);
  }
  @Get('report.csv') async report(
    @Req() request: Request,
    @Query() range: WorkforceAnalyticsRangeDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const content = Buffer.from(await this.insights.csv(request.auth!, range), 'utf8');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="citisphere-workforce-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return new StreamableFile(content);
  }
}
