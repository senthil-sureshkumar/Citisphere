import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator';
import { CreateAccessRequestDto } from './access-requests.dto';
import { AccessRequestsService } from './access-requests.service';

@Public()
@Controller('access-requests')
export class AccessRequestsController {
  constructor(private readonly accessRequests: AccessRequestsService) {}
  @Post() @Throttle({ default: { limit: 3, ttl: 60_000 } }) submit(@Body() input: CreateAccessRequestDto) {
    return this.accessRequests.submit(input);
  }
}
