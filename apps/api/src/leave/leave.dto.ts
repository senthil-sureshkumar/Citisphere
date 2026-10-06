import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateLeaveRequestDto {
  @IsString() @IsNotEmpty() policyId!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class DecideLeaveRequestDto {
  @IsIn(['APPROVED', 'REJECTED']) decision!: 'APPROVED' | 'REJECTED';
  @IsString() @MaxLength(500) note = '';
}

export class CreateLeavePolicyDto {
  @IsString() @Matches(/^[A-Z0-9_-]{2,20}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsNumber() @Min(0.5) @Max(365) annualDays!: number;
}

export class UpdateLeavePolicyDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @IsOptional() @IsNumber() @Min(0.5) @Max(365) annualDays?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateHolidayDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsDateString() holidayDate!: string;
}

export class UpdateHolidayDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsDateString() holidayDate?: string;
}
