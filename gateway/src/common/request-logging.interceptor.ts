import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Observable, tap } from 'rxjs';
import { MetricsService } from '../metrics/metrics.service';
import { getRequestId } from './request-context';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly label = 'HTTP';

  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<any>();
    const res = http.getResponse<any>();
    const started = Date.now();
    const requestId = getRequestId() || req.requestId || randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const method = req.method;
    const url = req.originalUrl || req.url;
    const route = req.route?.path || url.split('?')[0];
    console.log(JSON.stringify({ timestamp: new Date().toISOString(), level: 'info', service: 'banking-gateway', context: this.label, requestId, message: `--> ${method} ${url}` }));

    return next.handle().pipe(
      tap({
        next: () => this.finish(method, url, route, res.statusCode, started, requestId),
        error: () => this.finish(method, url, route, res.statusCode || 500, started, requestId),
      }),
    );
  }

  private finish(method: string, url: string, route: string, status: number | string, started: number, requestId: string): void {
    const numericStatus = Number(status) || 500;
    this.metrics.incHttp(method, route, numericStatus);
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: numericStatus >= 500 ? 'error' : 'info',
      service: 'banking-gateway',
      context: this.label,
      requestId,
      message: `<-- ${method} ${url} ${numericStatus} ${Date.now() - started}ms`,
    }));
  }
}
