import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../database/redis.module';

export interface SearchHit {
  id: number;
  name: string;
  email: string;
  mobile: string;
  city: string;
  state: string;
  status: string;
}

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async search(q: string, limit = 20): Promise<{ data: SearchHit[]; tookMs: number }> {
    const started = Date.now();
    const term = (q || '').toLowerCase().trim();
    if (!term) return { data: [], tookMs: Date.now() - started };

    try {
      const ids = await this.redis.sunion(`idx:name:${term}`, `idx:city:${term}`, `idx:state:${term}`);
      if (!ids.length) return { data: [], tookMs: Date.now() - started };

      const raw = await this.redis.mget(ids.map((id) => `cust:${id}`));
      const data = raw
        .filter((value): value is string => Boolean(value))
        .slice(0, limit)
        .map((value) => JSON.parse(value) as SearchHit);
      return { data, tookMs: Date.now() - started };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Redis search failed: ${message}`);
      throw new ServiceUnavailableException('Search index is temporarily unavailable');
    }
  }
}
