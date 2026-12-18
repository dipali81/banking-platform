import { Body, Controller, Inject, OnModuleInit, Post, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrpcClientService } from '../common/grpc-client.service';
import { AccountGrpcService } from '../grpc/grpc.interfaces';

export class CreateAccountDto {
  @IsInt() @IsNotEmpty() customerId!: number;
  @IsString() @IsNotEmpty() accountType!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @IsNotEmpty() initialBalance!: number;
}

@ApiTags('accounts')
@ApiBearerAuth('JWT')
@Controller('accounts')
@UseGuards(JwtAuthGuard)
export class AccountsController implements OnModuleInit {
  private accounts!: AccountGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.accounts = this.client.getService<AccountGrpcService>('AccountService');
  }

  @Post()
  create(@Body() dto: CreateAccountDto) {
    return this.grpc.call(
      this.accounts.createAccount(dto, this.grpc.metadata(), this.grpc.callOptions()),
      'AccountService.CreateAccount',
    );
  }
}
