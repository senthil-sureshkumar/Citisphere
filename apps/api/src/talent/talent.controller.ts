import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  CreateCourseDto,
  CreateGoalDto,
  CreateMyGoalDto,
  CreateReviewDto,
  EnrollDto,
  UpdateCourseDto,
  UpdateEnrollmentDto,
  UpdateGoalDto,
  UpdateReviewDto,
} from './talent.dto';
import { TalentService } from './talent.service';

@Controller('talent')
export class TalentController {
  constructor(private readonly talent: TalentService) {}
  @Get('goals') goals(@Req() request: Request, @Query('scope') scope?: string) {
    return this.talent.goals(request.auth!, scope === 'mine');
  }
  @Post('goals') createGoal(@Req() request: Request, @Body() input: CreateGoalDto) {
    return this.talent.createGoal(request.auth!, input);
  }
  @Post('goals/mine') createMyGoal(@Req() request: Request, @Body() input: CreateMyGoalDto) {
    return this.talent.createMyGoal(request.auth!, input);
  }
  @Patch('goals/:id') updateGoal(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateGoalDto) {
    return this.talent.updateGoal(request.auth!, id, input);
  }
  @Get('reviews') reviews(@Req() request: Request, @Query('scope') scope?: string) {
    return this.talent.reviews(request.auth!, scope === 'mine');
  }
  @Post('reviews') createReview(@Req() request: Request, @Body() input: CreateReviewDto) {
    return this.talent.createReview(request.auth!, input);
  }
  @Patch('reviews/:id') updateReview(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateReviewDto) {
    return this.talent.updateReview(request.auth!, id, input);
  }
  @Get('courses') courses(@Req() request: Request, @Query('scope') scope?: string) {
    return this.talent.courses(request.auth!, scope === 'mine');
  }
  @Post('courses') createCourse(@Req() request: Request, @Body() input: CreateCourseDto) {
    return this.talent.createCourse(request.auth!, input);
  }
  @Patch('courses/:id') updateCourse(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateCourseDto) {
    return this.talent.updateCourse(request.auth!, id, input);
  }
  @Post('enrollments') enroll(@Req() request: Request, @Body() input: EnrollDto) {
    return this.talent.enroll(request.auth!, input);
  }
  @Patch('enrollments/:id') updateEnrollment(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: UpdateEnrollmentDto,
  ) {
    return this.talent.updateEnrollment(request.auth!, id, input);
  }
}
