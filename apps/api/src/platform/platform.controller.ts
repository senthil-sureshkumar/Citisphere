import { Body, Controller, Delete, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator';
import { CreateOrganizationDto, PlatformLoginDto, RetireOrganizationDto, UpdateOrganizationDto } from './platform.dto';
import { PlatformService } from './platform.service';

@Public()
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}
  @Post('auth/login') @Throttle({ default: { limit: 6, ttl: 60_000 } }) login(@Body() input: PlatformLoginDto) {
    return this.platform.login(input);
  }
  @Get('organizations') list(@Headers('authorization') authorization?: string) {
    this.platform.authorize(authorization);
    return this.platform.list();
  }
  @Post('organizations') create(
    @Headers('authorization') authorization: string | undefined,
    @Body() input: CreateOrganizationDto,
  ) {
    const operator = this.platform.authorize(authorization);
    return this.platform.create(input, operator);
  }
  @Patch('organizations/:id') update(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Body() input: UpdateOrganizationDto,
  ) {
    this.platform.authorize(authorization);
    return this.platform.update(id, input);
  }
  @Delete('organizations/:id') remove(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') id: string,
    @Body() input: RetireOrganizationDto,
  ) {
    const operator = this.platform.authorize(authorization);
    return this.platform.retire(id, input, operator);
  }
}
