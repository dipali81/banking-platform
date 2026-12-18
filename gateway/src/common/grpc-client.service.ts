import { CallOptions, Metadata } from '@grpc/grpc-js';
import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { catchError, Observable, throwError, timeout, TimeoutError } from 'rxjs';
import { MetricsService } from '../metrics/metrics.service';
import { getRequestId } from './request-context';

const GRPC_CODE = {
  CANCELLED: 1,
  INVALID_ARGUMENT: 3,
  DEADLINE_EXCEEDED: 4,
  NOT_FOUND: 5,
  ALREADY_EXISTS: 6,
  PERMISSION_DENIED: 7,
  RESOURCE_EXHAUSTED: 8,
  UNAUTHENTICATED: 16,
  UNAVAILABLE: 14,
} as const;

@Injectable()
export class GrpcClientService {
  private readonly logger = new Logger(GrpcClientService.name);
  private readonly timeoutMs = Number(process.env.GRPC_CALL_TIMEOUT_MS || 5000);

  constructor(private readonly metrics: MetricsService) {}

  call<T>(source: Observable<T>, operation: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      source
        .pipe(
          timeout(this.timeoutMs),
          catchError((error) => throwError(() => this.mapError(error, operation))),
        )
        .subscribe({
          next: (value) => {
            this.metrics.incGrpc(operation, 'success');
            resolve(value);
          },
          error: (error) => {
            this.metrics.incGrpc(operation, 'error');
            reject(error);
          },
        });
    });
  }

  metadata(): Metadata {
    const metadata = new Metadata();
    const requestId = getRequestId();
    if (requestId) metadata.set('x-request-id', requestId);
    return metadata;
  }

  callOptions(): CallOptions {
    const deadline = new Date(Date.now() + this.timeoutMs);
    return { deadline };
  }

  private mapError(error: any, operation: string): HttpException {
    if (error instanceof HttpException) return error;
    if (error instanceof TimeoutError) {
      this.logger.error(`${operation} timed out after ${this.timeoutMs}ms`);
      return new GatewayTimeoutException('Upstream core service timed out');
    }
    const code = typeof error?.code === 'number' ? error.code : undefined;
    const message = error?.details || error?.message || 'Core service call failed';
    this.logger.error(`${operation} gRPC error code=${code ?? 'unknown'} message=${message}`);
    switch (code) {
      case GRPC_CODE.INVALID_ARGUMENT:
        return new HttpException(message, 400);
      case GRPC_CODE.NOT_FOUND:
        return new HttpException(message, 404);
      case GRPC_CODE.ALREADY_EXISTS:
        return new HttpException(message, 409);
      case GRPC_CODE.RESOURCE_EXHAUSTED:
        return new HttpException(message, 429);
      case GRPC_CODE.UNAUTHENTICATED:
        return new HttpException(message, 401);
      case GRPC_CODE.PERMISSION_DENIED:
        return new HttpException(message, 403);
      case GRPC_CODE.DEADLINE_EXCEEDED:
        return new GatewayTimeoutException('Upstream core service deadline exceeded');
      case GRPC_CODE.UNAVAILABLE:
      case GRPC_CODE.CANCELLED:
        return new ServiceUnavailableException('Core banking service is unavailable');
      default:
        return new BadGatewayException('Core banking service request failed');
    }
  }
}
