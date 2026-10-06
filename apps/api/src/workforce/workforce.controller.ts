import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import {
  AdjustAttendanceDto,
  AttendanceNoteDto,
  AttendanceRangeDto,
  CreateDocumentDto,
  CreateLifecyclePlanDto,
  CreateLifecycleTemplateDto,
  UpdateLifecycleTaskDto,
  UpdateLifecycleTemplateDto,
} from './workforce.dto';
import { WorkforceService } from './workforce.service';

@Controller()
export class WorkforceController {
  constructor(private readonly workforce: WorkforceService) {}
  @Get('profile/me') profile(@Req() request: Request) {
    return this.workforce.profile(request.auth!);
  }
  @Get('attendance') attendance(@Req() request: Request) {
    return this.workforce.attendance(request.auth!);
  }
  @Get('attendance/today') today(@Req() request: Request) {
    return this.workforce.attendanceToday(request.auth!);
  }
  @Get('attendance/team') teamAttendance(@Req() request: Request, @Query() range: AttendanceRangeDto) {
    return this.workforce.teamAttendance(request.auth!, range);
  }
  @Post('attendance/check-in') checkIn(@Req() request: Request, @Body() input: AttendanceNoteDto) {
    return this.workforce.checkIn(request.auth!, input);
  }
  @Post('attendance/check-out') checkOut(@Req() request: Request, @Body() input: AttendanceNoteDto) {
    return this.workforce.checkOut(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch('attendance/:id') adjustAttendance(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: AdjustAttendanceDto,
  ) {
    return this.workforce.adjustAttendance(request.auth!, id, input);
  }
  @Get('documents') documents(@Req() request: Request) {
    return this.workforce.documents(request.auth!);
  }
  @Post('documents') createDocument(@Req() request: Request, @Body() input: CreateDocumentDto) {
    return this.workforce.createDocument(request.auth!, input);
  }
  @Delete('documents/:id') deleteDocument(@Req() request: Request, @Param('id') id: string) {
    return this.workforce.deleteDocument(request.auth!, id);
  }
  @Get('documents/:id/content') async documentContent(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param('id') id: string,
  ) {
    const result = await this.workforce.documentContent(request.auth!, id);
    response.setHeader('Content-Type', result.document.contentType);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.document.fileName.replace(/["\\\r\n]/g, '_')}"`,
    );
    response.setHeader('Content-Length', result.content.length);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return new StreamableFile(result.content);
  }
  @Get('documents/:id/download-url') documentDownloadUrl(@Req() request: Request, @Param('id') id: string) {
    return this.workforce.documentDownloadUrl(request.auth!, id);
  }
  @Get('lifecycle/plans') plans(@Req() request: Request) {
    return this.workforce.lifecyclePlans(request.auth!);
  }
  @Roles(RoleCode.HR) @Get('lifecycle/templates') templates(@Req() request: Request) {
    return this.workforce.lifecycleTemplates(request.auth!);
  }
  @Roles(RoleCode.HR) @Post('lifecycle/templates') createTemplate(
    @Req() request: Request,
    @Body() input: CreateLifecycleTemplateDto,
  ) {
    return this.workforce.createLifecycleTemplate(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch('lifecycle/templates/:id') updateTemplate(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateLifecycleTemplateDto,
  ) {
    return this.workforce.updateLifecycleTemplate(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Delete('lifecycle/templates/:id') deleteTemplate(
    @Req() request: Request,
    @Param('id') id: string,
  ) {
    return this.workforce.deleteLifecycleTemplate(request.auth!, id);
  }
  @Roles(RoleCode.HR) @Post('lifecycle/plans') createPlan(
    @Req() request: Request,
    @Body() input: CreateLifecyclePlanDto,
  ) {
    return this.workforce.createLifecyclePlan(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Post('lifecycle/plans/:id/cancel') cancelPlan(@Req() request: Request, @Param('id') id: string) {
    return this.workforce.cancelLifecyclePlan(request.auth!, id);
  }
  @Patch('lifecycle/tasks/:id') updateTask(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateLifecycleTaskDto,
  ) {
    return this.workforce.updateLifecycleTask(request.auth!, id, input);
  }
}
