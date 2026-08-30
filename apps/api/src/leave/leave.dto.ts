import { IsDateString, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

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

