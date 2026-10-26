import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CreateServiceRequestDto, UpdateServiceRequestDto } from './service-requests.dto';
import { ServiceRequestsService } from './service-requests.service';

@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly serviceRequests: ServiceRequestsService) {}
  @Get() list(@Req() request: Request, @Query('scope') scope?: string) {
    return this.serviceRequests.list(request.auth!, scope === 'mine');
  }
  @Post() create(@Req() request: Request, @Body() input: CreateServiceRequestDto) {
    return this.serviceRequests.create(request.auth!, input);
  }
  @Patch(':id') update(@Req() request: Request, @Param('id') id: string, @Body() input: UpdateServiceRequestDto) {
    return this.serviceRequests.update(request.auth!, id, input);
  }
}
