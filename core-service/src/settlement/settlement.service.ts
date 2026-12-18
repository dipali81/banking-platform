import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { SettlementJob } from '../entities/settlement-job.entity';
import { SettlementTransaction } from '../entities/settlement-transaction.entity';

type SettlementOutcome =
  | { status: 'SETTLED' }
  | { status: 'FAILED'; error: string }
  | { status: 'FAILED_PERMANENT'; error: string }
  | { status: 'SKIPPED' };

@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);
  private static readonly MAX_ATTEMPTS = 3;

  constructor(
    @InjectRepository(Transfer) private readonly transfers: Repository<Transfer>,
    @InjectRepository(TransferAudit) private readonly audits: Repository<TransferAudit>,
    @InjectRepository(SettlementJob) private readonly jobs: Repository<SettlementJob>,
    @InjectRepository(SettlementTransaction) private readonly items: Repository<SettlementTransaction>,
    private readonly dataSource: DataSource,
  ) {}

  @Cron('0 1 * * *', { timeZone: 'Asia/Kolkata' })
  async handleCron(): Promise<void> {
    this.logger.log('Daily settlement processor started');
    try {
      await this.process();
    } catch (error) {
      // Never crash the scheduler tick; log and let the next run retry.
      this.logger.error('Daily settlement processor failed', error instanceof Error ? error.stack : String(error));
    }
  }

  async process(batchSize = 100): Promise<SettlementJob> {
    const runDate = new Date();
    const jobKey = `settlement-${runDate.toISOString().slice(0, 10)}-${runDate.getTime()}`;
    const job = await this.jobs.save(
      this.jobs.create({ jobKey, runDate, status: 'RUNNING', total: 0, succeeded: 0, failed: 0 }),
    );

    const failures: string[] = [];
    let total = 0;
    let succeeded = 0;
    let failed = 0;

    // Keep fetching batches until every eligible transfer has been attempted.
    for (;;) {
      const batch = await this.fetchBatch(batchSize);
      if (!batch.length) break;

      for (const transfer of batch) {
        total++;
        try {
          const outcome = await this.settleOne(job.id, transfer.id);
          if (outcome.status === 'SETTLED') {
            succeeded++;
          } else if (outcome.status === 'FAILED' || outcome.status === 'FAILED_PERMANENT') {
            failed++;
            failures.push(`${transfer.id},${transfer.idempotencyKey},${outcome.status},${this.csv(outcome.error)}`);
          }
          // SKIPPED means another worker/run already handled it.
        } catch (error) {
          // Unique attempt constraint / concurrent claim => treat as already handled.
          if (this.isDuplicateAttemptError(error)) {
            this.logger.warn(`Settlement attempt already claimed for transfer ${transfer.id}; skipping`);
            continue;
          }
          failed++;
          const message = error instanceof Error ? error.message : String(error);
          this.logger.error(`Settlement failed for transfer ${transfer.id}: ${message}`);
          failures.push(`${transfer.id},${transfer.idempotencyKey},ERROR,${this.csv(message)}`);
        }
      }

      if (batch.length < batchSize) break;
    }

    job.total = total;
    job.succeeded = succeeded;
    job.failed = failed;
    job.status = 'COMPLETED';
    await this.jobs.save(job);
    this.writeFailureReport(jobKey, failures);
    this.logger.log(`Settlement ${jobKey}: total=${total}, succeeded=${succeeded}, failed=${failed}`);
    return job;
  }

  private fetchBatch(batchSize: number): Promise<Transfer[]> {
    return this.transfers
      .createQueryBuilder('t')
      .leftJoin('t.settlementTransactions', 'st')
      .where('t.status IN (:...statuses)', { statuses: ['PENDING', 'FAILED'] })
      .groupBy('t.id')
      .having('COUNT(st.id) < :maxAttempts', { maxAttempts: SettlementService.MAX_ATTEMPTS })
      .orderBy('t.createdAt', 'ASC')
      .take(batchSize)
      .getMany();
  }

  /**
   * Atomically settles a single transfer.
   *
   * The transfer row is locked for update so concurrent workers cannot credit the
   * same transfer twice. Destination credit, settlement record, audit row, and
   * transfer status update all commit in one DB transaction.
   */
  private async settleOne(jobId: number, transferId: number): Promise<SettlementOutcome> {
    return this.dataSource.transaction(async (manager) => {
      const transfer = await manager.findOne(Transfer, {
        where: { id: transferId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!transfer) return { status: 'SKIPPED' };
      if (!['PENDING', 'FAILED'].includes(transfer.status)) {
        return { status: 'SKIPPED' };
      }

      const attempt = (await manager.count(SettlementTransaction, { where: { transferId: transfer.id } })) + 1;
      if (attempt > SettlementService.MAX_ATTEMPTS) {
        return { status: 'SKIPPED' };
      }

      const simulatedFailure =
        (transfer.remarks || '').toUpperCase().includes('FAIL')
          ? `Simulated settlement failure (attempt ${attempt}/${SettlementService.MAX_ATTEMPTS})`
          : null;

      if (simulatedFailure) {
        return this.recordFailure(manager, jobId, transfer, attempt, simulatedFailure);
      }

      const destination = await manager.findOne(Account, {
        where: { id: transfer.toAccountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!destination) {
        return this.recordFailure(manager, jobId, transfer, attempt, 'Destination account not found');
      }

      destination.balance = Number(destination.balance) + Number(transfer.amount);
      await manager.save(destination);

      await manager.save(
        manager.create(SettlementTransaction, {
          jobId,
          transferId: transfer.id,
          attempt,
          status: 'SUCCESS',
          error: null,
        }),
      );
      await manager.save(
        manager.create(TransferAudit, {
          transferId: transfer.id,
          action: 'SETTLEMENT_SUCCESS',
          detail: `Destination credited on attempt ${attempt}`,
        }),
      );

      transfer.status = 'SETTLED';
      transfer.failureReason = null;
      await manager.save(transfer);

      return { status: 'SETTLED' };
    });
  }

  private async recordFailure(
    manager: EntityManager,
    jobId: number,
    transfer: Transfer,
    attempt: number,
    error: string,
  ): Promise<SettlementOutcome> {
    const permanent = attempt >= SettlementService.MAX_ATTEMPTS;

    await manager.save(
      manager.create(SettlementTransaction, {
        jobId,
        transferId: transfer.id,
        attempt,
        status: 'FAILED',
        error,
      }),
    );
    await manager.save(
      manager.create(TransferAudit, {
        transferId: transfer.id,
        action: 'SETTLEMENT_FAILED',
        detail: error,
      }),
    );

    if (permanent) {
      const source = await manager.findOne(Account, {
        where: { id: transfer.fromAccountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!source) {
        throw new Error(`Source account ${transfer.fromAccountId} not found for refund`);
      }
      source.balance = Number(source.balance) + Number(transfer.amount);
      await manager.save(source);
      await manager.save(
        manager.create(TransferAudit, {
          transferId: transfer.id,
          action: 'TRANSFER_REVERSED',
          detail: `Reserved amount refunded after ${attempt} failed attempts`,
        }),
      );
      transfer.status = 'FAILED_PERMANENT';
      transfer.failureReason = error;
      await manager.save(transfer);
      return { status: 'FAILED_PERMANENT', error };
    }

    transfer.status = 'FAILED';
    transfer.failureReason = error;
    await manager.save(transfer);
    return { status: 'FAILED', error };
  }

  private writeFailureReport(jobKey: string, failures: string[]): void {
    const dir = join(process.cwd(), 'reports');
    mkdirSync(dir, { recursive: true });
    const lines = ['TransferId,IdempotencyKey,Attempt,Reason', ...failures];
    writeFileSync(join(dir, `${jobKey}-failures.csv`), lines.join('\n'), 'utf8');
  }

  private csv(value: string): string {
    return `"${String(value).replace(/"/g, '""')}"`;
  }

  private isDuplicateAttemptError(error: unknown): boolean {
    const anyErr = error as any;
    const code = anyErr?.code ?? anyErr?.driverError?.code;
    const message = String(anyErr?.message ?? anyErr?.driverError?.message ?? '');
    return code === 'ER_DUP_ENTRY' || message.includes('uq_settlement_tx_transfer_attempt');
  }
}
