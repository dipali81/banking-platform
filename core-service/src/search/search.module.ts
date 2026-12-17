import { Module } from '@nestjs/common';
import { RedisModule } from '../database/redis.module';
import { SearchService } from './search.service';
import { SearchController } from './search.controller';

@Module({
  imports: [RedisModule],
  controllers: [SearchController],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
