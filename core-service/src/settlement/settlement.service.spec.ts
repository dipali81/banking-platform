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
  let manager: any;

  beforeEach(async () => {
    batches = [];
    accounts = [
      { id: 1, balance: 70 },
      { id: 2, balance: 0 },
    ];
    manager = {
      findOne: jest.fn(async (_entity: unknown, options: any) => accounts.find((a) => a.id === options.where.id) ?? null),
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

  it('processes every batch, credits destinations, and marks transfers SETTLED', async () => {
    batches = [
      [
        { id: 10, idempotencyKey: 'txn-10', fromAccountId: 1, toAccountId: 2, amount: 20, remarks: 'salary' },
        { id: 11, idempotencyKey: 'txn-11', fromAccountId: 1, toAccountId: 2, amount: 30, remarks: 'rent' },
      ],
      [],
    ];

    const job = await service.process(2);

    expect(transfers.createQueryBuilder).toHaveBeenCalledTimes(2);
    expect(job.total).toBe(2);
    expect(job.succeeded).toBe(2);
    expect(job.failed).toBe(0);
    expect(accounts[1].balance).toBe(50);
    expect(transfers.update).toHaveBeenCalledWith(10, { status: 'SETTLED', failureReason: null });
    expect(transfers.update).toHaveBeenCalledWith(11, { status: 'SETTLED', failureReason: null });
    expect(audits.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'SETTLEMENT_SUCCESS' }));
  });

  it('retries failures and refunds the reserved amount on the third attempt', async () => {
    batches = [[
      { id: 12, idempotencyKey: 'txn-12', fromAccountId: 1, toAccountId: 2, amount: 40, remarks: 'FAIL-simulation' },
    ]];
    items.count.mockResolvedValue(2);

    const job = await service.process();

    expect(job.failed).toBe(1);
    expect(items.save).toHaveBeenCalledWith(expect.objectContaining({ attempt: 3, status: 'FAILED' }));
    expect(transfers.update).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ status: 'FAILED_PERMANENT' }),
    );
    expect(accounts[0].balance).toBe(110);
    expect(audits.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'TRANSFER_REVERSED' }));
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
});
