import { Controller, Get, Inject, OnModuleInit, Query, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrpcClientService } from '../common/grpc-client.service';
import { SearchGrpcService } from '../grpc/grpc.interfaces';

export class SearchDto {
  @IsString() @IsNotEmpty() q!: string;
  @IsOptional() limit = 20;
}

@ApiTags('search')
@ApiBearerAuth('JWT')
@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController implements OnModuleInit {
  private search!: SearchGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.search = this.client.getService<SearchGrpcService>('SearchService');
  }

  @Get('customers')
  customers(@Query() dto: SearchDto) {
    return this.grpc.call(
      this.search.searchCustomers(
        { q: dto.q, limit: Number(dto.limit) || 20 },
        this.grpc.metadata(),
        this.grpc.callOptions(),
      ),
      'SearchService.SearchCustomers',
    );
  }
}
