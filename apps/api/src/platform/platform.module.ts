import { Module } from '@nestjs/common';
import { AccessRequestsModule } from '../access-requests/access-requests.module';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';

@Module({ imports: [AccessRequestsModule], controllers: [PlatformController], providers: [PlatformService] })
export class PlatformModule {}
