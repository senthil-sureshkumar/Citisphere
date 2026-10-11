import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../common/roles.decorator';
import { RoleCode } from '../generated/prisma/enums';
import {
  ConvertCandidateDto,
  CreateApplicationDto,
  CreateJobDto,
  UpdateApplicationStageDto,
  UpdateJobDto,
} from './recruitment.dto';
import { RecruitmentService } from './recruitment.service';

@Roles(RoleCode.HR, RoleCode.EXECUTIVE)
@Controller('recruitment')
export class RecruitmentController {
  constructor(private readonly recruitment: RecruitmentService) {}
  @Get('demands') demands(@Req() request: Request) {
    return this.recruitment.demands(request.auth!);
  }
  @Roles(RoleCode.HR) @Post('demands/from-workforce-plan/:planId') createDemandFromWorkforcePlan(
    @Req() request: Request,
    @Param('planId') planId: string,
  ) {
    return this.recruitment.createDemandFromWorkforcePlan(request.auth!, planId);
  }
  @Get('jobs') jobs(@Req() request: Request) {
    return this.recruitment.jobs(request.auth!);
  }
  @Roles(RoleCode.HR) @Get('applications') applications(@Req() request: Request) {
    return this.recruitment.applications(request.auth!);
  }
  @Roles(RoleCode.HR) @Post('jobs') createJob(@Req() request: Request, @Body() input: CreateJobDto) {
    return this.recruitment.createJob(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch('jobs/:id') updateJob(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateJobDto,
  ) {
    return this.recruitment.updateJob(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Post('applications') createApplication(
    @Req() request: Request,
    @Body() input: CreateApplicationDto,
  ) {
    return this.recruitment.createApplication(request.auth!, input);
  }
  @Roles(RoleCode.HR) @Patch('applications/:id/stage') updateStage(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateApplicationStageDto,
  ) {
    return this.recruitment.updateStage(request.auth!, id, input);
  }
  @Roles(RoleCode.HR) @Post('applications/:id/convert') convert(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: ConvertCandidateDto,
  ) {
    return this.recruitment.convertCandidate(request.auth!, id, input);
  }
}
