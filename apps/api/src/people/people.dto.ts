import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { EmployeeStatus, RoleCode, ScopeType } from '../generated/prisma/enums';

export class CreateEmployeeDto {
  @IsString() @IsNotEmpty() employeeNumber!: string;
  @IsString() @IsNotEmpty() firstName!: string;
  @IsString() @IsNotEmpty() lastName!: string;
  @IsEmail() workEmail!: string;
  @IsString() @IsNotEmpty() jobTitle!: string;
  @IsString() @IsNotEmpty() departmentId!: string;
  @IsOptional() @IsString() teamId?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsDateString() joinedAt?: string;
  @IsEnum(RoleCode) role: RoleCode = RoleCode.EMPLOYEE;
  @IsEnum(ScopeType) scope: ScopeType = ScopeType.SELF;
}

export class CreateInvitationDto {
  @IsEmail() email!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) firstName!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) lastName!: string;
  @IsString() @IsNotEmpty() @MaxLength(40) employeeNumber!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) jobTitle!: string;
  @IsString() @IsNotEmpty() departmentId!: string;
  @IsOptional() @IsString() teamId?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsDateString() joinedAt?: string;
  @IsEnum(RoleCode) roleCode: RoleCode = RoleCode.EMPLOYEE;
  @IsEnum(ScopeType) scopeType: ScopeType = ScopeType.SELF;
}

export class UpdateUserAccessDto {
  @IsEnum(RoleCode) roleCode!: RoleCode;
  @IsEnum(ScopeType) scopeType!: ScopeType;
  @IsOptional() @IsString() departmentId?: string;
}

export class ImportInvitationsDto {
  @IsString() @IsNotEmpty() @MaxLength(100_000) csv!: string;
}

export class UpdateEmployeeDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) jobTitle?: string;
  @IsOptional() @IsString() departmentId?: string | null;
  @IsOptional() @IsString() managerId?: string | null;
  @IsOptional() @IsString() locationId?: string | null;
  @IsOptional() @IsString() teamId?: string | null;
  @IsOptional() @IsEnum(EmployeeStatus) status?: EmployeeStatus;
  @IsDateString() effectiveAt!: string;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

// Blank clears the field. Otherwise 6+ digits, using only digits, spaces and + - ( ) .
const PHONE = /^(\s*|\s*(?=(?:\D*\d){6})[0-9+() .-]+\s*)$/;
const PHONE_MESSAGE = { message: '$property must be a phone number with at least 6 digits' };

export class UpdateEmployeeContactDto {
  @IsOptional() @IsDateString() dateOfBirth?: string | null;
  @IsOptional() @IsEmail() personalEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(40) @Matches(PHONE, PHONE_MESSAGE) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(240) addressLine?: string | null;
  @IsOptional() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @IsString() @MaxLength(120) emergencyContactName?: string | null;
  @IsOptional() @IsString() @MaxLength(40) @Matches(PHONE, PHONE_MESSAGE) emergencyContactPhone?: string | null;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class UpdateEmployeeStatutoryDto {
  @IsIn(['PERMANENT', 'PROBATION', 'CONTRACT', 'CONSULTANT', 'INTERN', 'APPRENTICE']) employmentType!: string;
  @IsOptional() @IsDateString() probationEndDate?: string | null;
  @IsOptional() @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]$/) panNumber?: string | null;
  @IsOptional() @Matches(/^\d{12}$/) uanNumber?: string | null;
  @IsOptional() @Matches(/^\d{10}$/) esicNumber?: string | null;
  @IsIn(['NEW', 'OLD']) taxRegime!: string;
  @IsOptional() @Matches(/^\d{4}$/) bankAccountLast4?: string | null;
  @IsOptional() @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/) bankIfsc?: string | null;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
