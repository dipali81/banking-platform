import { Controller, Get, Inject, OnModuleInit, Query, Res, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrpcClientService } from '../common/grpc-client.service';
import { StatementGrpcService } from '../grpc/grpc.interfaces';

export class GetStatementDto {
  @Type(() => Number) @IsInt() @IsNotEmpty() accountId!: number;
  @IsOptional() @IsString() fromDate?: string;
  @IsOptional() @IsString() toDate?: string;
  @IsOptional() @IsIn(['CREDIT', 'DEBIT', 'ALL']) type: 'CREDIT' | 'DEBIT' | 'ALL' = 'ALL';
  @IsOptional() @Type(() => Number) @IsInt() page = 1;
  @IsOptional() @Type(() => Number) @IsInt() limit = 20;
  @IsOptional() @IsIn(['JSON', 'CSV', 'PDF']) format: 'JSON' | 'CSV' | 'PDF' = 'JSON';
}

@ApiTags('statements')
@ApiBearerAuth('JWT')
@Controller('statement')
@UseGuards(JwtAuthGuard)
export class StatementsController implements OnModuleInit {
  private statements!: StatementGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.statements = this.client.getService<StatementGrpcService>('StatementService');
  }

  @Get()
  async get(@Query() dto: GetStatementDto, @Res() res: Response) {
    const result = await this.grpc.call(
      this.statements.getStatement(dto, this.grpc.metadata(), this.grpc.callOptions()),
      'StatementService.GetStatement',
    );
    if (dto.format === 'CSV' || dto.format === 'PDF') {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      return res.send(Buffer.from(result.fileContentBase64, 'base64'));
    }
    return res.json(result);
  }
}
