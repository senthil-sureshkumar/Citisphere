import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { RoleCode, ScopeType } from '../generated/prisma/enums';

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

