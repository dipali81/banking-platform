import { Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StatementGrpcService } from '../grpc/grpc.interfaces';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Response } from 'express';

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
export class StatementsController {
  private readonly statements: StatementGrpcService;

  constructor(@Inject('BANKING_PACKAGE') client: ClientGrpc) {
    this.statements = client.getService<StatementGrpcService>('StatementService');
  }

  @Get()
  async get(@Query() dto: GetStatementDto, @Res() res: Response) {
    const result = await lastValueFrom(this.statements.getStatement(dto));
    if (dto.format === 'CSV' || dto.format === 'PDF') {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      return res.send(Buffer.from(result.fileContentBase64, 'base64'));
    }
    return res.json(result);
  }
}
