import { Controller, Get, Inject, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { GrpcClientService } from './common/grpc-client.service';

interface HealthCheckResponse {
  status: string;
  service: string;
  timestamp: string;
  db: boolean;
  redis: boolean;
}

interface HealthGrpcService {
  check(data: Record<string, never>, metadata?: unknown, options?: unknown): any;
}

@ApiTags('health')
@SkipThrottle()
@Controller()
export class HealthController implements OnModuleInit {
  private health!: HealthGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.health = this.client.getService<HealthGrpcService>('HealthService');
  }

  @Get('health')
  live() {
    return {
      status: 'UP',
      service: 'banking-gateway',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health/live')
  liveness() {
    return this.live();
  }

  @Get('health/ready')
  async readiness() {
    // Readiness verifies the core dependency is reachable and its DB/Redis checks pass.
    const core = (await this.grpc.call(
      this.health.check({}, this.grpc.metadata(), this.grpc.callOptions()),
      'HealthService.Check',
    )) as HealthCheckResponse;
    const ready = core?.status === 'UP';
    const body = {
      status: ready ? 'UP' : 'DEGRADED',
      service: 'banking-gateway',
      timestamp: new Date().toISOString(),
      dependencies: {
        core,
      },
    };
    if (!ready) {
      throw new ServiceUnavailableException(body);
    }
    return body;
  }
}
