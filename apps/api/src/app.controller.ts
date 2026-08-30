import { Controller, Get } from '@nestjs/common';
import { Public } from './common/public.decorator';
@Controller()
export class AppController {
  @Public() @Get('health') health() { return { service: 'citisphere-api', status: 'ok', version: '0.1.0', timestamp: new Date().toISOString() }; }
}

