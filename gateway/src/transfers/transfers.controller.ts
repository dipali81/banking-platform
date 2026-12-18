import { Body, Controller, Get, Inject, OnModuleInit, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrpcClientService } from '../common/grpc-client.service';
import { TransferGrpcService } from '../grpc/grpc.interfaces';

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
export class TransfersController implements OnModuleInit {
  private transfers!: TransferGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.transfers = this.client.getService<TransferGrpcService>('TransferService');
  }

  @Post()
  create(@Body() dto: CreateTransferDto, @Req() req: { user: { username: string } }) {
    // No blind retries here: transfer creation is protected by idempotencyKey.
    return this.grpc.call(
      this.transfers.createTransfer(
        { ...dto, initiatedBy: req.user.username },
        this.grpc.metadata(),
        this.grpc.callOptions(),
      ),
      'TransferService.CreateTransfer',
    );
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.grpc.call(
      this.transfers.getTransfer({ id: Number(id) }, this.grpc.metadata(), this.grpc.callOptions()),
      'TransferService.GetTransfer',
    );
  }
}
