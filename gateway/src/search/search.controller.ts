import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SearchGrpcService } from '../grpc/grpc.interfaces';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SearchDto {
  @IsString() @IsNotEmpty() q!: string;
  @IsOptional() limit = 20;
}

@ApiTags('search')
@ApiBearerAuth('JWT')
@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  private readonly search: SearchGrpcService;

  constructor(@Inject('BANKING_PACKAGE') client: ClientGrpc) {
    this.search = client.getService<SearchGrpcService>('SearchService');
  }

  @Get('customers')
  customers(@Query() dto: SearchDto) {
    return lastValueFrom(this.search.searchCustomers({ q: dto.q, limit: Number(dto.limit) || 20 }));
  }
}
