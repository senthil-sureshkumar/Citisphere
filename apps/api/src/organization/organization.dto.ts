import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateCompanySettingsDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) timezone!: string;
  @IsString() @Matches(/^[a-z]{2}(?:-[A-Z]{2})?$/) locale!: string;
  @IsString() @Matches(/^[A-Z]{3}$/) currency!: string;
  @IsString() @Matches(/^#[0-9A-Fa-f]{6}$/) primaryColor!: string;
}

export class CreateDepartmentDto {
  @IsString() @Matches(/^[A-Z0-9_-]{2,20}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
}
export class UpdateDepartmentDto { @IsString() @IsNotEmpty() @MaxLength(100) name!: string; }

export class CreateLocationDto {
  @IsString() @Matches(/^[A-Z0-9_-]{2,20}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) city!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) country!: string;
}
export class UpdateLocationDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) country?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateTeamDto {
  @IsString() @Matches(/^[A-Z0-9_-]{2,20}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @IsNotEmpty() departmentId!: string;
}
export class UpdateTeamDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @IsNotEmpty() departmentId?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
