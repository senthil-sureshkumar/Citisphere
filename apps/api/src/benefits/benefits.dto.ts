import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateBenefitPlanDto {
  @IsString() @IsNotEmpty() @MaxLength(40) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) description!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) provider!: string;
  @IsNumber() @Min(0) @Max(100000000) employeeContribution = 0;
  @IsNumber() @Min(0) @Max(100000000) employerContribution = 0;
}

export class UpdateBenefitPlanDto {
  @IsOptional() @IsBoolean() active?: boolean;
}

export class EnrollBenefitDto {
  @IsString() @IsNotEmpty() planId!: string;
  @IsOptional() @IsString() employeeId?: string;
}
