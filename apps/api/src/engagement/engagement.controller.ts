import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CreatePulseDto, RespondPulseDto, UpdatePulseDto } from './engagement.dto';
import { EngagementService } from './engagement.service';
@Controller('engagement')
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}
  @Get('pulses') list(@Req() request: Request) {
    return this.engagement.list(request.auth!);
  }
  @Post('pulses') create(@Req() request: Request, @Body() input: CreatePulseDto) {
    return this.engagement.create(request.auth!, input);
  }
  @Patch('pulses/:id') update(@Req() request: Request, @Param('id') id: string, @Body() input: UpdatePulseDto) {
    return this.engagement.update(request.auth!, id, input);
  }
  @Post('pulses/:id/respond') respond(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() input: RespondPulseDto,
  ) {
    return this.engagement.respond(request.auth!, id, input);
  }
  @Get('pulses/:id/analytics') analytics(@Req() request: Request, @Param('id') id: string) {
    return this.engagement.analytics(request.auth!, id);
  }
}
