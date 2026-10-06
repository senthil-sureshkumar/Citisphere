import { Module } from '@nestjs/common';
import { EmailOperationsController } from './email-operations.controller';
import { EmailDeliveryService } from './email-delivery.service';
import { EmailOperationsService } from './email-operations.service';

@Module({ controllers: [EmailOperationsController], providers: [EmailOperationsService, EmailDeliveryService] })
export class EmailOperationsModule {}
