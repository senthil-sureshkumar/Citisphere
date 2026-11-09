import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator';
import {
  ActivateDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  MfaPreferenceDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyEmailOtpDto,
  VerifyMfaDto,
  VerifyPasswordResetOtpDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import { isProductionLike } from '../runtime-environment';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setSessionCookie(response: Response, result: { token: string; expiresAt: Date }) {
    response.cookie(process.env.SESSION_COOKIE_NAME ?? 'citisphere_session', result.token, {
      httpOnly: true,
      secure: isProductionLike(),
      sameSite: 'lax',
      expires: result.expiresAt,
      path: '/',
      priority: 'high',
    });
  }

  @Public()
  @Post('login')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(@Body() input: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.login(input, { ipAddress: request.ip, userAgent: request.get('user-agent') });
    if ('mfaRequired' in result) return result;
    this.setSessionCookie(response, result);
    return { user: result.user, mfaRequired: false };
  }

  @Public()
  @Post('login/verify')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async verifyMfa(
    @Body() input: VerifyMfaDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.verifyMfa(input, { ipAddress: request.ip, userAgent: request.get('user-agent') });
    this.setSessionCookie(response, result);
    return { user: result.user };
  }

  @Public()
  @Post('login/resend')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  resendLoginOtp(@Body() input: ResendOtpDto) {
    return this.auth.resendLoginOtp(input);
  }

  @Public() @Post('activate') @Throttle({ default: { limit: 8, ttl: 60_000 } }) activate(@Body() input: ActivateDto) {
    return this.auth.activate(input);
  }
  @Public() @Get('invitations/:token') @Throttle({ default: { limit: 20, ttl: 60_000 } }) invitation(
    @Param('token') token: string,
  ) {
    return this.auth.invitation(token);
  }
  @Public() @Post('forgot-password') @Throttle({ default: { limit: 5, ttl: 60_000 } }) forgotPassword(
    @Body() input: ForgotPasswordDto,
  ) {
    return this.auth.forgotPassword(input);
  }
  @Public() @Post('reset-password') @Throttle({ default: { limit: 8, ttl: 60_000 } }) resetPassword(
    @Body() input: ResetPasswordDto,
  ) {
    return this.auth.resetPassword(input);
  }
  @Public()
  @Post('password-reset/request')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestPasswordResetOtp(@Body() input: ForgotPasswordDto) {
    return this.auth.requestPasswordResetOtp(input);
  }
  @Public()
  @Post('password-reset/resend')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  resendPasswordResetOtp(@Body() input: ResendOtpDto) {
    return this.auth.resendPasswordResetOtp(input);
  }
  @Public()
  @Post('password-reset/verify')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  verifyPasswordResetOtp(@Body() input: VerifyPasswordResetOtpDto) {
    return this.auth.verifyPasswordResetOtp(input);
  }
  @Public()
  @Post('password-reset/complete')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  completePasswordReset(@Body() input: ResetPasswordDto) {
    return this.auth.resetPassword(input);
  }
  @Get('me') me(@Req() request: Request) {
    return { user: request.auth };
  }
  @Get('sessions') sessions(@Req() request: Request) {
    return this.auth.sessions(request.auth!.userId, request.auth!.sessionId);
  }
  @Post('change-password') changePassword(@Req() request: Request, @Body() input: ChangePasswordDto) {
    return this.auth.changePassword(request.auth!.userId, request.auth!.organizationId, request.auth!.sessionId, input);
  }
  @Get('mfa') mfaStatus(@Req() request: Request) {
    return this.auth.mfaStatus(request.auth!.userId);
  }
  @Post('mfa') setMfa(@Req() request: Request, @Body() input: MfaPreferenceDto) {
    return this.auth.setMfa(request.auth!.userId, request.auth!.organizationId, input);
  }
  @Post('email-verification/request')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  requestEmailVerification(@Req() request: Request) {
    return this.auth.requestEmailVerification(request.auth!.userId, request.auth!.organizationId);
  }
  @Post('email-verification/resend')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  resendEmailVerification(@Req() request: Request, @Body() input: ResendOtpDto) {
    return this.auth.resendEmailVerification(request.auth!.userId, request.auth!.organizationId, input);
  }
  @Post('email-verification/verify')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  verifyEmail(@Req() request: Request, @Body() input: VerifyEmailOtpDto) {
    return this.auth.verifyEmail(request.auth!.userId, request.auth!.organizationId, input);
  }
  @Post('sessions/:id/revoke') revokeSession(@Req() request: Request, @Param('id') id: string) {
    return this.auth.revokeSession(request.auth!.userId, id);
  }
  @Post('logout') async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(request.auth!.sessionId);
    response.clearCookie(process.env.SESSION_COOKIE_NAME ?? 'citisphere_session', {
      httpOnly: true,
      secure: isProductionLike(),
      sameSite: 'lax',
      path: '/',
      priority: 'high',
    });
    return { message: 'Logged out' };
  }
}
