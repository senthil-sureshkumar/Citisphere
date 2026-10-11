import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApplicationStage, JobStatus } from '../generated/prisma/enums';

export class CreateJobDto {
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) description!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) location!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) employmentType!: string;
  @IsOptional() @IsInt() @Min(1) headcount: number = 1;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() recruitmentDemandId?: string;
  @IsOptional() @IsEnum(JobStatus) status: JobStatus = JobStatus.DRAFT;
}
export class UpdateJobDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) location?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) employmentType?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsEnum(JobStatus) status?: JobStatus;
}
export class CreateApplicationDto {
  @IsString() @IsNotEmpty() jobOpeningId!: string;
  @IsString() @IsNotEmpty() firstName!: string;
  @IsString() @IsNotEmpty() lastName!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() phone?: string;
  @IsString() @IsNotEmpty() source!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
export class UpdateApplicationStageDto {
  @IsEnum(ApplicationStage) stage!: ApplicationStage;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ConvertCandidateDto {
  @IsString() @IsNotEmpty() @MaxLength(40) employeeNumber!: string;
  @IsDateString() startDate!: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsString() templateId?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) jobTitle?: string;
}
