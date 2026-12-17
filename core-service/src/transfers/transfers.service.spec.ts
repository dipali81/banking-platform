import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { TransfersService } from './transfers.service';

describe('TransfersService', () => {
  let service: TransfersService;
  let transferRepo: any;
  let dataSource: any;

  const buildModule = async (accounts: any[]) => {
    const manager = {
      findOne: jest.fn(async (_entity: unknown, options: any) => accounts.find((a) => a.id === options.where.id) ?? null),
      create: jest.fn((_entity: unknown, data: any) => data),
      save: jest.fn(async (entity: any) => ({ id: 99, ...entity })),
    };
    transferRepo = { findOne: jest.fn().mockResolvedValue(null) };
    dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransfersService,
        { provide: getRepositoryToken(Transfer), useValue: transferRepo },
        { provide: getRepositoryToken(Account), useValue: {} },
        { provide: getRepositoryToken(TransferAudit), useValue: {} },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    return { module, manager };
  };

  it('returns the existing transfer when the idempotency key is duplicated', async () => {
    const existing = { id: 7, idempotencyKey: 'dup-1' };
    const { module } = await buildModule([]);
    transferRepo.findOne.mockResolvedValue(existing);
    service = module.get(TransfersService);

    const result = await service.create({ idempotencyKey: 'dup-1', fromAccountId: 1, toAccountId: 2, amount: 10 });

    expect(result).toBe(existing);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rejects a transfer when the source balance is insufficient', async () => {
    const { module } = await buildModule([
      { id: 1, balance: 10 },
      { id: 2, balance: 50 },
    ]);
    service = module.get(TransfersService);

    await expect(
      service.create({ idempotencyKey: 'low-1', fromAccountId: 1, toAccountId: 2, amount: 20 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reserves funds, creates a PENDING transfer, and writes an initiation audit entry', async () => {
    const accounts = [
      { id: 1, balance: 100 },
      { id: 2, balance: 50 },
    ];
    const { module, manager } = await buildModule(accounts);
    service = module.get(TransfersService);

    const result = await service.create({
      idempotencyKey: 'ok-1', fromAccountId: 1, toAccountId: 2, amount: 30, remarks: 'rent',
    });

    expect(result.status).toBe('PENDING');
    expect(accounts[0].balance).toBe(70);
    expect(accounts[1].balance).toBe(50);
    expect(manager.findOne).toHaveBeenCalledWith(Account, {
      where: { id: 1 },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TRANSFER_INITIATED' }),
    );
    expect(manager.save).toHaveBeenCalledTimes(3);
  });

  it('rejects a transfer to the same account', async () => {
    const { module } = await buildModule([]);
    service = module.get(TransfersService);

    await expect(
      service.create({ idempotencyKey: 'same-1', fromAccountId: 1, toAccountId: 1, amount: 5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
