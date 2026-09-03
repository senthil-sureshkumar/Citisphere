import { IsDateString, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { EmployeeStatus, RoleCode, ScopeType } from '../generated/prisma/enums';

export class CreateEmployeeDto {
  @IsString() @IsNotEmpty() employeeNumber!: string;
  @IsString() @IsNotEmpty() firstName!: string;
  @IsString() @IsNotEmpty() lastName!: string;
  @IsEmail() workEmail!: string;
  @IsString() @IsNotEmpty() jobTitle!: string;
  @IsString() @IsNotEmpty() departmentId!: string;
  @IsOptional() @IsString() managerId?: string;
  @IsEnum(RoleCode) role: RoleCode = RoleCode.EMPLOYEE;
  @IsEnum(ScopeType) scope: ScopeType = ScopeType.SELF;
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

export class UpdateEmployeeContactDto {
  @IsOptional() @IsEmail() personalEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(40) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(240) addressLine?: string | null;
  @IsOptional() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @IsString() @MaxLength(120) emergencyContactName?: string | null;
  @IsOptional() @IsString() @MaxLength(40) emergencyContactPhone?: string | null;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
