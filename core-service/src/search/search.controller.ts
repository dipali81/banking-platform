import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { SearchService } from './search.service';

@Controller()
export class SearchController {
  constructor(private readonly service: SearchService) {}

  @GrpcMethod('SearchService', 'SearchCustomers')
  search(dto: { q: string; limit: number }) {
    return this.service.search(dto.q, dto.limit || 20);
  }
}
