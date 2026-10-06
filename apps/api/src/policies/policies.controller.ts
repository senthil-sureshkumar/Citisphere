import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CreatePolicyDto } from './policies.dto';
import { PoliciesService } from './policies.service';
@Controller('policies')
export class PoliciesController {
  constructor(private readonly policies: PoliciesService) {}
  @Get() list(@Req() request: Request) {
    return this.policies.list(request.auth!);
  }
  @Post() create(@Req() request: Request, @Body() input: CreatePolicyDto) {
    return this.policies.create(request.auth!, input);
  }
  @Post(':id/publish') publish(@Req() request: Request, @Param('id') id: string) {
    return this.policies.publish(request.auth!, id);
  }
  @Post(':id/acknowledge') acknowledge(@Req() request: Request, @Param('id') id: string) {
    return this.policies.acknowledge(request.auth!, id);
  }
}
