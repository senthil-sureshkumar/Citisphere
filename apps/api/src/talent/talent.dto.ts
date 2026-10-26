import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CourseStatus, ReviewStatus } from '../generated/prisma/enums';
export class CreateGoalDto {
  @IsString() @IsNotEmpty() employeeId!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(1500) description!: string;
  @IsOptional() @IsString() @MaxLength(1500) successCriteria?: string;
  @IsDateString() targetDate!: string;
}
export class CreateMyGoalDto {
  @IsString() @IsNotEmpty() @MaxLength(160) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(1500) description!: string;
  @IsString() @IsNotEmpty() @MaxLength(1500) successCriteria!: string;
  @IsDateString() targetDate!: string;
}
export class UpdateGoalDto {
  @IsInt() @Min(0) @Max(100) progress!: number;
}
export class CreateReviewDto {
  @IsString() employeeId!: string;
  @IsString() @IsNotEmpty() cycleName!: string;
  @IsDateString() dueDate!: string;
}
export class UpdateReviewDto {
  @IsEnum(ReviewStatus) status!: ReviewStatus;
  @IsOptional() @IsString() @MaxLength(3000) summary?: string;
  @IsOptional() @IsInt() @Min(1) @Max(5) rating?: number;
}
export class CreateCourseDto {
  @IsString() @IsNotEmpty() title!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) description!: string;
  @IsInt() @Min(5) @Max(10000) durationMinutes!: number;
  @IsEnum(CourseStatus) status: CourseStatus = CourseStatus.PUBLISHED;
}
export class UpdateCourseDto {
  @IsOptional() @IsString() @IsNotEmpty() title?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(2000) description?: string;
  @IsOptional() @IsInt() @Min(5) @Max(10000) durationMinutes?: number;
  @IsOptional() @IsEnum(CourseStatus) status?: CourseStatus;
}
export class EnrollDto {
  @IsString() courseId!: string;
  @IsOptional() @IsString() employeeId?: string;
}
export class UpdateEnrollmentDto {
  @IsInt() @Min(0) @Max(100) progress!: number;
}
