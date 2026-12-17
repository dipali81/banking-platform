import { Body, Controller, Inject, Post, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { IsInt, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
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
export class AccountsController {
  private readonly accounts: AccountGrpcService;

  constructor(@Inject('BANKING_PACKAGE') client: ClientGrpc) {
    this.accounts = client.getService<AccountGrpcService>('AccountService');
  }

  @Post()
  create(@Body() dto: CreateAccountDto) {
    return lastValueFrom(this.accounts.createAccount(dto));
  }
}
