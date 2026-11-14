import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import {
  AdjustAttendanceDto,
  AttendanceNoteDto,
  AttendanceRangeDto,
  CreateLifecyclePlanDto,
  CreateLifecycleTemplateDto,
  UpdateLifecycleTaskDto,
  UpdateLifecycleTemplateDto,
  UpdateProfilePhotoDto,
  UploadDocumentQueryDto,
} from './workforce.dto';
import { WorkforceService } from './workforce.service';

@Controller()
export class WorkforceController {
  constructor(private readonly workforce: WorkforceService) {}
  @Get('profile/me') profile(@Req() request: Request) {
    return this.workforce.profile(request.auth!);
  }
  @Get('profile/photo') async profilePhoto(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.sendProfilePhoto(request, response);
  }
  @Get('profile/photo/:employeeId') async scopedProfilePhoto(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param('employeeId') employeeId: string,
  ) {
    return this.sendProfilePhoto(request, response, employeeId);
  }
  @Put('profile/photo') updateProfilePhoto(@Req() request: Request, @Body() input: UpdateProfilePhotoDto) {
    return this.workforce.updateProfilePhoto(request.auth!, input);
  }
  @Delete('profile/photo') deleteProfilePhoto(@Req() request: Request) {
    return this.workforce.deleteProfilePhoto(request.auth!);
  }
  private async sendProfilePhoto(request: Request, response: Response, employeeId?: string) {
    const result = await this.workforce.profilePhotoContent(request.auth!, employeeId);
    response.setHeader('Content-Type', result.photo.contentType);
    response.setHeader('Content-Disposition', 'inline');
    response.setHeader('Content-Length', result.content.length);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return new StreamableFile(result.content);
  }
  @Get('attendance') attendance(@Req() request: Request, @Query() range: AttendanceRangeDto) {
    return this.workforce.attendance(request.auth!, range);
  }
  @Get('activity/me') personalActivity(@Req() request: Request) {
    return this.workforce.personalActivity(request.auth!);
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
  @Get('documents') documents(@Req() request: Request, @Query('scope') scope?: string) {
    return this.workforce.documents(request.auth!, scope === 'mine');
  }
  @Post('documents/upload') uploadDocument(@Req() request: Request, @Query() query: UploadDocumentQueryDto) {
    return this.workforce.uploadDocument(request.auth!, query, request);
  }
  @Delete('documents/:id') deleteDocument(@Req() request: Request, @Param('id') id: string) {
    return this.workforce.deleteDocument(request.auth!, id);
  }
  @Get('documents/:id/content') async documentContent(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Param('id') id: string,
    @Query('preview') preview?: string,
  ) {
    const result = await this.workforce.documentContent(request.auth!, id);
    const previewable = /^(application\/pdf|image\/(png|jpeg)|text\/plain)$/.test(result.document.contentType);
    response.setHeader('Content-Type', result.document.contentType);
    response.setHeader(
      'Content-Disposition',
      `${preview === '1' && previewable ? 'inline' : 'attachment'}; filename="${result.document.fileName.replace(/["\\\r\n]/g, '_')}"`,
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
