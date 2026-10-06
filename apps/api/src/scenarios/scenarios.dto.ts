import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { WorkforceScenarioStatus } from '../generated/prisma/enums';

export class ScenarioAssumptionsDto {
  @IsOptional() @IsInt() @Min(0) @Max(100_000) addEmployees?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) removeEmployees?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) departmentHeadcountTarget?: number;
  @IsOptional() @IsInt() @Min(-100_000) @Max(100_000) hiringTargetAdjustment?: number;
}

export class CreateScenarioDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(1_000) description?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsDateString() baselineFrom!: string;
  @IsDateString() baselineTo!: string;
  @ValidateNested() @Type(() => ScenarioAssumptionsDto) assumptions!: ScenarioAssumptionsDto;
  @IsOptional() @IsEnum(WorkforceScenarioStatus) status?: WorkforceScenarioStatus;
}

export class UpdateScenarioDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(1_000) description?: string;
  @IsOptional() @IsDateString() baselineFrom?: string;
  @IsOptional() @IsDateString() baselineTo?: string;
  @IsOptional() @ValidateNested() @Type(() => ScenarioAssumptionsDto) assumptions?: ScenarioAssumptionsDto;
  @IsOptional() @IsEnum(WorkforceScenarioStatus) status?: WorkforceScenarioStatus;
}

export class CompareScenarioDto {
  @IsOptional() @IsString() @IsNotEmpty() againstId?: string;
}
