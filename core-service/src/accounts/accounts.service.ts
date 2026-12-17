import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Customer } from '../entities/customer.entity';
import { CreateAccountDto } from './dto/account.dto';

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
  ) {}

  async create(dto: CreateAccountDto): Promise<Account> {
    const customer = await this.customers.findOne({ where: { id: dto.customerId } });
    if (!customer) throw new NotFoundException(`Customer ${dto.customerId} not found`);
    if (dto.initialBalance < 0) throw new BadRequestException('Initial balance cannot be negative');

    const account = this.accounts.create({
      customerId: dto.customerId,
      accountNumber: `ACC${Date.now()}${Math.floor(Math.random() * 1000)}`,
      accountType: dto.accountType.toUpperCase(),
      balance: dto.initialBalance,
      status: 'ACTIVE',
    });
    return this.accounts.save(account);
  }
}
