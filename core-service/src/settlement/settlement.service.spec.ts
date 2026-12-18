import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { SettlementJob } from '../entities/settlement-job.entity';
import { SettlementTransaction } from '../entities/settlement-transaction.entity';
import { SettlementService } from './settlement.service';

describe('SettlementService', () => {
  let service: SettlementService;
  let transfers: any;
  let jobs: any;
  let items: any;
  let audits: any;
  let dataSource: any;
  let batches: any[][];
  let accounts: any[];
  let transferRows: any[];
  let txCountByTransfer: Record<number, number>;
  let manager: any;

  beforeEach(async () => {
    batches = [];
    accounts = [
      { id: 1, balance: 70 },
      { id: 2, balance: 0 },
    ];
    transferRows = [];
    txCountByTransfer = {};

    manager = {
      findOne: jest.fn(async (entity: unknown, options: any) => {
        if (entity === Transfer) return transferRows.find((t) => t.id === options.where.id) ?? null;
        if (entity === Account) return accounts.find((a) => a.id === options.where.id) ?? null;
        return null;
      }),
      count: jest.fn(async (entity: unknown, options: any) => {
        if (entity === SettlementTransaction) return txCountByTransfer[options.where.transferId] ?? 0;
        return 0;
      }),
      create: jest.fn((_entity: unknown, data: any) => data),
      save: jest.fn(async (entity: any) => entity),
    };

    const qb: any = {
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      having: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => batches.shift() ?? []),
    };
    transfers = { createQueryBuilder: jest.fn(() => qb), update: jest.fn() };
    jobs = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((data) => data),
      save: jest.fn(async (job: any) => ({ id: 1, ...job })),
    };
    items = {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((data) => data),
      save: jest.fn(),
    };
    audits = { create: jest.fn((data) => data), save: jest.fn() };
    dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettlementService,
        { provide: getRepositoryToken(Transfer), useValue: transfers },
        { provide: getRepositoryToken(TransferAudit), useValue: audits },
        { provide: getRepositoryToken(SettlementJob), useValue: jobs },
        { provide: getRepositoryToken(SettlementTransaction), useValue: items },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = module.get(SettlementService);
  });

  it('processes every batch, credits destinations, and marks transfers SETTLED atomically', async () => {
    transferRows = [
      { id: 10, idempotencyKey: 'txn-10', fromAccountId: 1, toAccountId: 2, amount: 20, remarks: 'salary', status: 'PENDING', failureReason: null },
      { id: 11, idempotencyKey: 'txn-11', fromAccountId: 1, toAccountId: 2, amount: 30, remarks: 'rent', status: 'PENDING', failureReason: null },
    ];
    batches = [[{ id: 10 }, { id: 11 }], []];

    const job = await service.process(2);

    expect(transfers.createQueryBuilder).toHaveBeenCalledTimes(2);
    expect(job.total).toBe(2);
    expect(job.succeeded).toBe(2);
    expect(job.failed).toBe(0);
    expect(accounts[1].balance).toBe(50);
    expect(transferRows.find((t) => t.id === 10)?.status).toBe('SETTLED');
    expect(transferRows.find((t) => t.id === 11)?.status).toBe('SETTLED');
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SETTLEMENT_SUCCESS', transferId: 10 }),
    );
    // destination credit + settlement tx + audit + transfer status per transfer = 4 saves each
    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
  });

  it('retries failures and refunds the reserved amount on the third attempt', async () => {
    transferRows = [
      { id: 12, idempotencyKey: 'txn-12', fromAccountId: 1, toAccountId: 2, amount: 40, remarks: 'FAIL-simulation', status: 'FAILED', failureReason: 'old' },
    ];
    batches = [[{ id: 12 }]];
    txCountByTransfer[12] = 2;

    const job = await service.process();

    expect(job.failed).toBe(1);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ transferId: 12, attempt: 3, status: 'FAILED' }));
    expect(transferRows[0].status).toBe('FAILED_PERMANENT');
    expect(accounts[0].balance).toBe(110);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'TRANSFER_REVERSED', transferId: 12 }));
  });

  it('skips a transfer that is no longer eligible (idempotent/concurrent-safe)', async () => {
    transferRows = [
      { id: 13, idempotencyKey: 'txn-13', fromAccountId: 1, toAccountId: 2, amount: 10, remarks: 'ok', status: 'SETTLED', failureReason: null },
    ];
    batches = [[{ id: 13 }]];

    const job = await service.process();

    expect(job.total).toBe(1);
    expect(job.succeeded).toBe(0);
    expect(job.failed).toBe(0);
    expect(accounts[1].balance).toBe(0); // no double credit
  });

  it('allows a second run on the same day with a distinct job key', async () => {
    await service.process();
    await service.process();

    expect(jobs.findOne).not.toHaveBeenCalled();
    const runKeys = jobs.save.mock.calls
      .filter((call: any[]) => call[0].status === 'RUNNING')
      .map((call: any[]) => call[0].jobKey);
    expect(runKeys).toHaveLength(2);
    expect(runKeys[0]).not.toBe(runKeys[1]);
    expect(runKeys[1]).toMatch(/^settlement-\d{4}-\d{2}-\d{2}-\d+$/);
  });

  it('treats a duplicate settlement attempt as already claimed (no double credit)', async () => {
    transferRows = [
      { id: 14, idempotencyKey: 'txn-14', fromAccountId: 1, toAccountId: 2, amount: 15, remarks: 'ok', status: 'PENDING', failureReason: null },
    ];
    batches = [[{ id: 14 }]];
    manager.save = jest.fn(async (entity: any) => {
      if (entity?.transferId === 14 && entity?.attempt !== undefined) {
        // emulate DB transaction rollback for the already-credited destination
        accounts[1].balance = 0;
        const duplicate: any = new Error('Duplicate entry for uq_settlement_tx_transfer_attempt');
        duplicate.code = 'ER_DUP_ENTRY';
        throw duplicate;
      }
      return entity;
    });

    const job = await service.process();

    expect(job.failed).toBe(0);
    expect(accounts[1].balance).toBe(0);
    expect(transferRows[0].status).toBe('PENDING');
  });
});
