import { Controller, Get, Req, Res, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import { InsightsService } from './insights.service';

@Controller('insights')
@Roles(RoleCode.HR, RoleCode.EXECUTIVE)
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}
  @Get('summary') summary(@Req() request: Request) { return this.insights.summary(request.auth!); }
  @Get('report.csv') async report(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const content = Buffer.from(await this.insights.csv(request.auth!), 'utf8');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="citisphere-workforce-${new Date().toISOString().slice(0, 10)}.csv"`);
    return new StreamableFile(content);
  }
}
