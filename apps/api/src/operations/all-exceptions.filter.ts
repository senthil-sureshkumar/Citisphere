import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { isSerializationConflict } from '../prisma/prisma-errors';
import { isProductionLike } from '../runtime-environment';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private diagnostics(exception: unknown) {
    const failure = exception as { code?: unknown; stack?: unknown };
    return {
      code: typeof failure?.code === 'string' ? failure.code : undefined,
      stack:
        typeof failure?.stack === 'string'
          ? failure.stack
              .split('\n')
              .filter((line) => line.trimStart().startsWith('at '))
              .slice(0, 8)
          : undefined,
    };
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    // A lost Serializable conflict is an expected outcome that the client can retry, not a server fault.
    const conflict = !(exception instanceof HttpException) && isSerializationConflict(exception);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : conflict
          ? HttpStatus.CONFLICT
          : HttpStatus.INTERNAL_SERVER_ERROR;
    const known = exception instanceof HttpException ? exception.getResponse() : null;
    const requestId = String(response.getHeader('x-request-id') ?? 'unavailable');
    const detail =
      typeof known === 'string'
        ? { message: known }
        : known && typeof known === 'object'
          ? known
          : { message: conflict ? 'This record changed at the same time. Please try again.' : 'Internal server error' };

    const log = {
      event: 'http.request.failed',
      requestId,
      method: request.method,
      path: request.path,
      status,
      error: exception instanceof Error ? exception.name : 'UnknownError',
      // Stack frames and error codes make a production 500 diagnosable; messages may hold personal data.
      ...(status >= 500 ? this.diagnostics(exception) : {}),
      ...(isProductionLike() ? {} : { detail: exception instanceof Error ? exception.message : String(exception) }),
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
