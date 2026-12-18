import { Controller, Inject, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../database/redis.module';

@Controller()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @GrpcMethod('HealthService', 'Check')
  async check() {
    let db = false;
    let redis = false;
    try {
      await this.dataSource.query('SELECT 1');
      db = true;
    } catch (error) {
      this.logger.error(`DB health check failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    try {
      const pong = await this.redis.ping();
      redis = pong === 'PONG';
    } catch (error) {
      this.logger.error(`Redis health check failed: ${error instanceof Error ? error.message : String(error)}`);
    }

    const status = db && redis ? 'UP' : 'DEGRADED';
    return { status, service: 'core-service', timestamp: new Date().toISOString(), db, redis };
  }
}
