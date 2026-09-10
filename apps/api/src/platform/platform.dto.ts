import { IsEmail, IsIn, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class PlatformLoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(12) password!: string;
}

export class CreateOrganizationDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(80) slug!: string;
  @IsIn(['TEAM', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']) plan!: 'TEAM' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
  @IsEmail() adminEmail!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) adminFirstName!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) adminLastName!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) adminJobTitle!: string;
}

export class UpdateOrganizationDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
}

export class RetireOrganizationDto {
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) confirmation!: string;
  @IsString() @IsNotEmpty() @MinLength(10) @MaxLength(500) reason!: string;
}
