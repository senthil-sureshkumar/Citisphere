import { Module } from '@nestjs/common';
import { EmailOperationsController } from './email-operations.controller';
import { EmailOperationsService } from './email-operations.service';

@Module({ controllers: [EmailOperationsController], providers: [EmailOperationsService] })
export class EmailOperationsModule {}
