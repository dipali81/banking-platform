import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS_CLIENT = 'REDIS_CLIENT';

@Injectable()
export class RedisConnection extends Redis implements OnModuleDestroy {
  private readonly logger = new Logger(RedisConnection.name);

  constructor() {
    super({
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT || 6379),
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    });
    this.on('error', (error) => {
      // Log but do not crash the process; callers handle unavailable cache.
      this.logger.error(`Redis error: ${error.message}`);
    });
    this.on('connect', () => this.logger.log('Redis connected'));
    this.on('end', () => this.logger.warn('Redis connection closed'));
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.status === 'end') return;
      await this.quit();
      this.logger.log('Redis connection closed gracefully');
    } catch (error) {
      this.logger.error(`Error closing Redis connection: ${error instanceof Error ? error.message : String(error)}`);
      this.disconnect();
    }
  }
}

@Global()
@Module({
  providers: [RedisConnection, { provide: REDIS_CLIENT, useExisting: RedisConnection }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
