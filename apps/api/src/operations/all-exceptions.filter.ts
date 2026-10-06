import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const known = exception instanceof HttpException ? exception.getResponse() : null;
    const requestId = String(response.getHeader('x-request-id') ?? 'unavailable');
    const detail =
      typeof known === 'string'
        ? { message: known }
        : known && typeof known === 'object'
          ? known
          : { message: 'Internal server error' };

    const log = {
      event: 'http.request.failed',
      requestId,
      method: request.method,
      path: request.path,
      status,
      error: exception instanceof Error ? exception.name : 'UnknownError',
      ...(process.env.NODE_ENV === 'production'
        ? {}
        : { detail: exception instanceof Error ? exception.message : String(exception) }),
    };
    console.error(JSON.stringify(log));

    response.status(status).json({
      ...detail,
      statusCode: status,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.path,
    });
  }
}
