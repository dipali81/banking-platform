import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_CLIENT } from '../database/redis.module';
import { SearchService } from './search.service';

describe('SearchService', () => {
  let service: SearchService;
  let redis: any;

  beforeEach(async () => {
    redis = { sunion: jest.fn().mockResolvedValue([]), mget: jest.fn().mockResolvedValue([]) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [SearchService, { provide: REDIS_CLIENT, useValue: redis }],
    }).compile();
    service = module.get(SearchService);
  });

  it('returns matching customers with a sub-100ms measured lookup', async () => {
    const hit = { id: 1, name: 'Asha Patil', city: 'Pune', state: 'MH', status: 'ACTIVE' };
    redis.sunion.mockResolvedValue(['1']);
    redis.mget.mockResolvedValue([JSON.stringify(hit)]);

    const result = await service.search('pu', 10);

    expect(redis.sunion).toHaveBeenCalledWith('idx:name:pu', 'idx:city:pu', 'idx:state:pu');
    expect(result.data).toEqual([hit]);
    expect(result.tookMs).toBeLessThan(100);
  });

  it('does not touch Redis for an empty query', async () => {
    const result = await service.search('   ');
    expect(result.data).toEqual([]);
    expect(redis.sunion).not.toHaveBeenCalled();
  });

  it('applies the requested result limit', async () => {
    redis.sunion.mockResolvedValue(['1', '2', '3']);
    redis.mget.mockResolvedValue([
      JSON.stringify({ id: 1 }), JSON.stringify({ id: 2 }), JSON.stringify({ id: 3 }),
    ]);
    const result = await service.search('a', 2);
    expect(result.data).toHaveLength(2);
  });
});
