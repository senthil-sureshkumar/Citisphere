import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator';
import { ActivateDto, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Post('login')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(@Body() input: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.login(input, { ipAddress: request.ip, userAgent: request.get('user-agent') });
    response.cookie(process.env.SESSION_COOKIE_NAME ?? 'citisphere_session', result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      expires: result.expiresAt,
      path: '/',
    });
    return { user: result.user };
  }

  @Public() @Post('activate') @Throttle({ default: { limit: 8, ttl: 60_000 } }) activate(@Body() input: ActivateDto) { return this.auth.activate(input); }
  @Get('me') me(@Req() request: Request) { return { user: request.auth }; }
  @Get('sessions') sessions(@Req() request: Request) { return this.auth.sessions(request.auth!.userId, request.auth!.sessionId); }
  @Post('sessions/:id/revoke') revokeSession(@Req() request: Request, @Param('id') id: string) { return this.auth.revokeSession(request.auth!.userId, id); }
  @Post('logout') async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(request.auth!.sessionId);
    response.clearCookie(process.env.SESSION_COOKIE_NAME ?? 'citisphere_session', { path: '/' });
    return { message: 'Logged out' };
  }
}
