import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const COMPANY_SIZES = ['1-50', '51-200', '201-1000', '1000+'] as const;
export const PLAN_INTERESTS = ['TEAM', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE', 'NOT_SURE'] as const;

export class CreateAccessRequestDto {
  @IsString() @IsNotEmpty() @MaxLength(120) fullName!: string;
  @IsEmail() @MaxLength(254) workEmail!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) companyName!: string;
  @IsIn(COMPANY_SIZES) companySize!: (typeof COMPANY_SIZES)[number];
  @IsOptional() @IsIn(PLAN_INTERESTS) planInterest?: (typeof PLAN_INTERESTS)[number];
  @IsOptional() @IsString() @MaxLength(1000) message?: string;
  /** Honeypot: real people never see or fill this field, bots usually do. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class UpdateAccessRequestDto {
  @IsIn(['NEW', 'CONTACTED', 'CLOSED']) status!: 'NEW' | 'CONTACTED' | 'CLOSED';
}
