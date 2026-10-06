import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateWorkforcePlanDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(1_000) description?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() selectedScenarioId?: string;
  @IsDateString() planningPeriodStart!: string;
  @IsDateString() planningPeriodEnd!: string;
  @IsOptional() @IsDateString() baselineDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) targetHeadcount?: number;
  @IsOptional() @IsString() ownerUserId?: string;
}

export class UpdateWorkforcePlanDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(1_000) description?: string;
  @IsOptional() @IsDateString() planningPeriodStart?: string;
  @IsOptional() @IsDateString() planningPeriodEnd?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) targetHeadcount?: number;
  @IsOptional() @IsString() ownerUserId?: string;
}

export class WorkforcePlanDecisionDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class ArchiveWorkforcePlanDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
