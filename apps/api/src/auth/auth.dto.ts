import { IsBoolean, IsEmail, IsNotEmpty, IsString, Length, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsString() @IsNotEmpty() organizationSlug!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(10) password!: string;
}

export class ActivateDto {
  @IsString() @Length(32, 200) token!: string;
  @IsString() @MinLength(12) password!: string;
}

export class ForgotPasswordDto {
  @IsString() @IsNotEmpty() organizationSlug!: string;
  @IsEmail() email!: string;
}

export class ResetPasswordDto {
  @IsString() @Length(32, 200) token!: string;
  @IsString() @MinLength(12) password!: string;
}

export class ChangePasswordDto {
  @IsString() @MinLength(10) currentPassword!: string;
  @IsString() @MinLength(12) newPassword!: string;
}

export class VerifyMfaDto {
  @IsString() @Length(32, 200) challengeToken!: string;
  @IsString() @Matches(/^\d{6}$/) code!: string;
}

export class ResendOtpDto {
  @IsString() @Length(32, 200) challengeToken!: string;
}

export class VerifyEmailOtpDto extends VerifyMfaDto {}

export class VerifyPasswordResetOtpDto extends VerifyMfaDto {}

export class MfaPreferenceDto {
  @IsBoolean() enabled!: boolean;
  @IsString() @MinLength(10) currentPassword!: string;
}
