import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { AccountsService } from './accounts.service';
import { CreateAccountDto } from './dto/account.dto';
import { Account } from '../entities/account.entity';

@Controller()
export class AccountsController {
  constructor(private readonly service: AccountsService) {}

  @GrpcMethod('AccountService', 'CreateAccount')
  async create(dto: CreateAccountDto): Promise<Record<string, unknown>> {
    const a = await this.service.create(dto);
    return {
      id: a.id,
      customerId: a.customerId,
      accountNumber: a.accountNumber,
      accountType: a.accountType,
      balance: Number(a.balance),
      status: a.status,
      createdAt: new Date(a.createdAt).toISOString(),
    };
  }
}
