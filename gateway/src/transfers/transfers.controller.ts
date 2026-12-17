import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TransferGrpcService } from '../grpc/grpc.interfaces';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';

export class CreateTransferDto {
  @IsString() @IsNotEmpty()
  idempotencyKey!: string;
  @IsInt() @IsNotEmpty()
  fromAccountId!: number;
  @IsInt() @IsNotEmpty()
  toAccountId!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()
  amount!: number;
  @IsOptional() @IsString()
  remarks?: string;
}

@ApiTags('transfers')
@ApiBearerAuth('JWT')
@Controller('transfer')
@UseGuards(JwtAuthGuard)
export class TransfersController {
  private readonly transfers: TransferGrpcService;

  constructor(@Inject('BANKING_PACKAGE') client: ClientGrpc) {
    this.transfers = client.getService<TransferGrpcService>('TransferService');
  }

  @Post()
  create(@Body() dto: CreateTransferDto, @Req() req: { user: { username: string } }) {
    return lastValueFrom(
      this.transfers.createTransfer({ ...dto, initiatedBy: req.user.username }),
    );
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return lastValueFrom(this.transfers.getTransfer({ id: Number(id) }));
  }
}
