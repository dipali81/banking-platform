import { Injectable } from '@nestjs/common';

type CounterMap = Map<string, { labels: Record<string, string>; value: number }>;

@Injectable()
export class MetricsService {
  private readonly httpRequests: CounterMap = new Map();
  private readonly grpcCalls: CounterMap = new Map();

  incHttp(method: string, route: string, status: number | string): void {
    this.increment(this.httpRequests, `${method}|${route}|${status}`, {
      method: method.toUpperCase(),
      route: route || 'unknown',
      status: String(status),
    });
  }

  incGrpc(operation: string, result: 'success' | 'error'): void {
    this.increment(this.grpcCalls, `${operation}|${result}`, { operation, result });
  }

  snapshot(): string {
    const lines = [
      '# HELP http_requests_total Total HTTP requests handled by the gateway.',
      '# TYPE http_requests_total counter',
      ...this.render(this.httpRequests, 'http_requests_total'),
      '# HELP grpc_client_calls_total Total gRPC calls made by the gateway.',
      '# TYPE grpc_client_calls_total counter',
      ...this.render(this.grpcCalls, 'grpc_client_calls_total'),
    ];
    return `${lines.join('\n')}\n`;
  }

  private increment(target: CounterMap, key: string, labels: Record<string, string>): void {
    const current = target.get(key);
    if (current) current.value += 1;
    else target.set(key, { labels, value: 1 });
  }

  private render(counter: CounterMap, name: string): string[] {
    return [...counter.values()]
      .sort((a, b) => JSON.stringify(a.labels).localeCompare(JSON.stringify(b.labels)))
      .map(({ labels, value }) => {
        const labelText = Object.entries(labels)
          .map(([key, val]) => `${key}="${String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`)
          .join(',');
        return `${name}{${labelText}} ${value}`;
      });
  }
}
