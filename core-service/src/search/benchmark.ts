import 'dotenv/config';
import Redis from 'ioredis';
import { SearchService } from './search.service';

const ITERATIONS = 100;
const TERMS = ['pu', 'mu', 'be', 'hy', 'ch', 'ko', 'ah', 'ja', 'customer 1', 'customer 25'];
const TARGET_MS = 100;

async function benchmark(): Promise<void> {
  const redis = new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: () => null,
    lazyConnect: true,
  });
  redis.on('error', () => undefined);
  await redis.connect();
  await redis.ping();

  const search = new SearchService(redis);
  const timings: number[] = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const result = await search.search(TERMS[i % TERMS.length], 20);
    timings.push(result.tookMs);
  }

  const sorted = [...timings].sort((a, b) => a - b);
  const avg = timings.reduce((sum, value) => sum + value, 0) / timings.length;
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const max = sorted[sorted.length - 1];
  const hits = (await redis.scard('idx:city:pu')) + (await redis.scard('idx:city:mu'));

  console.log(`Real Redis benchmark: ${ITERATIONS} searches over ${hits} indexed city entries`);
  console.log(`average=${avg.toFixed(2)}ms  p95=${p95}ms  max=${max}ms  target=${TARGET_MS}ms`);
  console.log(avg < TARGET_MS && p95 < TARGET_MS ? 'PASS: target met' : 'FAIL: target not met');

  await redis.quit();
  if (avg >= TARGET_MS || p95 >= TARGET_MS) process.exit(1);
}

benchmark().catch((error) => {
  console.error(error);
  process.exit(1);
});
