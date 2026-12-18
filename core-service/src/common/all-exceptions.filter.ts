import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { BaseRpcExceptionFilter, RpcException } from '@nestjs/microservices';
import { throwError } from 'rxjs';

@Catch()
export class AllExceptionsFilter extends BaseRpcExceptionFilter {
  private readonly logger = new Logger('RpcException');

  catch(exception: unknown, host: ArgumentsHost) {
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const response = exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      typeof response === 'string'
        ? response
        : (response as any)?.message || (exception instanceof Error ? exception.message : 'Internal server error');

    if (status >= 500) {
      this.logger.error(`RPC error status=${status} message=${JSON.stringify(message)}`, exception instanceof Error ? exception.stack : undefined);
    } else {
      this.logger.warn(`RPC error status=${status} message=${JSON.stringify(message)}`);
    }

    // Preserve an HTTP-like status for the gateway error mapper.
    return throwError(() => ({ code: this.grpcCodeFor(status), details: Array.isArray(message) ? message.join(', ') : String(message), status }));
  }

  private grpcCodeFor(status: number): number {
    switch (status) {
      case 400: return 3;  // INVALID_ARGUMENT
      case 401: return 16; // UNAUTHENTICATED
      case 403: return 7;  // PERMISSION_DENIED
      case 404: return 5;  // NOT_FOUND
      case 409: return 6;  // ALREADY_EXISTS
      case 429: return 8;  // RESOURCE_EXHAUSTED
      case 503: return 14; // UNAVAILABLE
      case 504: return 4;  // DEADLINE_EXCEEDED
      default: return 13;  // INTERNAL
    }
  }
}
