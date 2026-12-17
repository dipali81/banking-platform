import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { CreateTransferDto } from './dto/transfer.dto';

@Injectable()
export class TransfersService {
  constructor(
    @InjectRepository(Transfer) private readonly transfers: Repository<Transfer>,
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
    @InjectRepository(TransferAudit) private readonly audits: Repository<TransferAudit>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateTransferDto): Promise<Transfer> {
    const duplicate = await this.transfers.findOne({ where: { idempotencyKey: dto.idempotencyKey } });
    if (duplicate) return duplicate;

    if (dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestException('Source and destination accounts must differ');
    }
    if (!(dto.amount > 0)) {
      throw new BadRequestException('Amount must be greater than zero');
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const from = await manager.findOne(Account, {
          where: { id: dto.fromAccountId },
          lock: { mode: 'pessimistic_write' },
        });
        const to = await manager.findOne(Account, {
          where: { id: dto.toAccountId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!from || !to) throw new NotFoundException('Account not found');

        const balance = Number(from.balance);
        if (balance < dto.amount) throw new BadRequestException('Insufficient balance');

        // Reserve the funds at initiation. The destination is credited by the
        // settlement processor, so the transfer lifecycle is PENDING -> SETTLED.
        from.balance = balance - dto.amount;
        await manager.save(from);

        const transfer = manager.create(Transfer, {
          idempotencyKey: dto.idempotencyKey,
          fromAccountId: dto.fromAccountId,
          toAccountId: dto.toAccountId,
          amount: dto.amount,
          remarks: dto.remarks ?? null,
          initiatedBy: dto.initiatedBy ?? null,
          status: 'PENDING',
        });
        const saved = await manager.save(transfer);

        await manager.save(
          manager.create(TransferAudit, {
            transfer: saved,
            transferId: saved.id,
            action: 'TRANSFER_INITIATED',
            detail: `Reserved ${dto.amount} from ${dto.fromAccountId}; awaiting settlement to ${dto.toAccountId}`,
          }),
        );
        return saved;
      });
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        const existing = await this.transfers.findOne({ where: { idempotencyKey: dto.idempotencyKey } });
        if (existing) return existing;
      }
      throw error;
    }
  }

  async findOne(id: number): Promise<Transfer> {
    const transfer = await this.transfers.findOne({ where: { id } });
    if (!transfer) throw new NotFoundException(`Transfer ${id} not found`);
    return transfer;
  }
}
