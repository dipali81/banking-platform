import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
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
  let candidates: any[];

  beforeEach(async () => {
    candidates = [];
    const qb: any = {
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      having: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => candidates),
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettlementService,
        { provide: getRepositoryToken(Transfer), useValue: transfers },
        { provide: getRepositoryToken(TransferAudit), useValue: audits },
        { provide: getRepositoryToken(SettlementJob), useValue: jobs },
        { provide: getRepositoryToken(SettlementTransaction), useValue: items },
      ],
    }).compile();
    service = module.get(SettlementService);
  });

  it('settles pending transfers and records audit entries', async () => {
    candidates = [{ id: 10, idempotencyKey: 'txn-10', remarks: 'salary' }];

    const job = await service.process();

    expect(job.status).toBe('COMPLETED');
    expect(job.total).toBe(1);
    expect(job.succeeded).toBe(1);
    expect(job.failed).toBe(0);
    expect(transfers.update).toHaveBeenCalledWith(10, { status: 'SETTLED', failureReason: null });
    expect(audits.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'SETTLEMENT_SUCCESS' }));
  });

  it('retries failures and marks them permanent on the third attempt', async () => {
    candidates = [{ id: 11, idempotencyKey: 'txn-11', remarks: 'FAIL-simulation' }];
    items.count.mockResolvedValue(2);

    const job = await service.process();

    expect(job.failed).toBe(1);
    expect(transfers.update).toHaveBeenCalledWith(
      11,
      expect.objectContaining({ status: 'FAILED_PERMANENT' }),
    );
    expect(items.save).toHaveBeenCalledWith(expect.objectContaining({ attempt: 3, status: 'FAILED' }));
    expect(audits.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'SETTLEMENT_FAILED' }));
  });

  it('is idempotent for a day when the job already exists', async () => {
    const existing = { id: 5, jobKey: 'settlement-today', status: 'COMPLETED' };
    jobs.findOne.mockResolvedValue(existing);

    const job = await service.process();

    expect(job).toBe(existing);
    expect(transfers.createQueryBuilder).not.toHaveBeenCalled();
  });
});
