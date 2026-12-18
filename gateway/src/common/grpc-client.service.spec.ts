import { ServiceUnavailableException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { MetricsService } from '../metrics/metrics.service';
import { GrpcClientService } from './grpc-client.service';
import { requestContext } from './request-context';

describe('GrpcClientService', () => {
  const metrics = { incGrpc: jest.fn() } as unknown as MetricsService;
  let service: GrpcClientService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new GrpcClientService(metrics);
  });

  it('propagates the request id as gRPC metadata', () => {
    const metadata = requestContext.run({ requestId: 'req-123' }, () => service.metadata());
    expect(metadata.get('x-request-id')).toEqual(['req-123']);
  });

  it('resolves successful calls and records the metric', async () => {
    await expect(service.call(of({ ok: true }), 'Test.Call')).resolves.toEqual({ ok: true });
    expect(metrics.incGrpc).toHaveBeenCalledWith('Test.Call', 'success');
  });

  it('maps UNAVAILABLE to 503 and records the error metric', async () => {
    const source = throwError(() => ({ code: 14, details: 'connection refused' }));
    await expect(service.call(source, 'Test.Call')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(metrics.incGrpc).toHaveBeenCalledWith('Test.Call', 'error');
  });
});
