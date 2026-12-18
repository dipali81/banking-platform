import { Global, Module } from '@nestjs/common';
import { MetricsService } from '../metrics/metrics.service';
import { GrpcClientService } from './grpc-client.service';

@Global()
@Module({
  providers: [GrpcClientService, MetricsService],
  exports: [GrpcClientService, MetricsService],
})
export class CommonModule {}
