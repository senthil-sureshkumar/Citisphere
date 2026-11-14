import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { WorkforceController } from './workforce.controller';
import { WorkforceService } from './workforce.service';

@Module({ controllers: [WorkforceController], providers: [WorkforceService] })
export class WorkforceModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // An upload that is refused (not signed in, not allowed, too large) is answered without reading its body.
    // Closing the connection makes the server drop the unread bytes instead of draining them.
    consumer
      .apply((_request: Request, response: Response, next: NextFunction) => {
        response.setHeader('Connection', 'close');
        next();
      })
      .forRoutes({ path: 'documents/upload', method: RequestMethod.POST });
  }
}
