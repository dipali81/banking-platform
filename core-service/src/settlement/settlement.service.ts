import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { DataSource, Repository } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Transfer } from '../entities/transfer.entity';
import { TransferAudit } from '../entities/transfer-audit.entity';
import { SettlementJob } from '../entities/settlement-job.entity';
import { SettlementTransaction } from '../entities/settlement-transaction.entity';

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
    await this.process();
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
        const attempt = (await this.items.count({ where: { transferId: transfer.id } })) + 1;
        const error = await this.creditDestination(transfer, attempt);

        if (error) {
          failed++;
          const permanent = attempt >= SettlementService.MAX_ATTEMPTS;
          const status = permanent ? 'FAILED_PERMANENT' : 'FAILED';
          await this.items.save(
            this.items.create({ jobId: job.id, transferId: transfer.id, attempt, status: 'FAILED', error }),
          );
          await this.audits.save(
            this.audits.create({ transferId: transfer.id, action: 'SETTLEMENT_FAILED', detail: error }),
          );
          if (permanent) {
            await this.refundSource(transfer);
            await this.audits.save(
              this.audits.create({
                transferId: transfer.id,
                action: 'TRANSFER_REVERSED',
                detail: `Reserved amount refunded after ${attempt} failed attempts`,
              }),
            );
          }
          await this.transfers.update(transfer.id, { status, failureReason: error });
          failures.push(`${transfer.id},${transfer.idempotencyKey},${attempt},${error}`);
        } else {
          succeeded++;
          await this.items.save(
            this.items.create({ jobId: job.id, transferId: transfer.id, attempt, status: 'SUCCESS', error: null }),
          );
          await this.audits.save(
            this.audits.create({
              transferId: transfer.id,
              action: 'SETTLEMENT_SUCCESS',
              detail: `Destination credited on attempt ${attempt}`,
            }),
          );
          await this.transfers.update(transfer.id, { status: 'SETTLED', failureReason: null });
        }
      }

      total += batch.length;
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

  private async creditDestination(transfer: Transfer, attempt: number): Promise<string | null> {
    if ((transfer.remarks || '').toUpperCase().includes('FAIL')) {
      return `Simulated settlement failure (attempt ${attempt}/${SettlementService.MAX_ATTEMPTS})`;
    }
    try {
      await this.dataSource.transaction(async (manager) => {
        const destination = await manager.findOne(Account, {
          where: { id: transfer.toAccountId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!destination) throw new Error('Destination account not found');
        destination.balance = Number(destination.balance) + Number(transfer.amount);
        await manager.save(destination);
      });
      return null;
    } catch (error: any) {
      return error?.message || 'Settlement failed';
    }
  }

  private async refundSource(transfer: Transfer): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const source = await manager.findOne(Account, {
        where: { id: transfer.fromAccountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!source) throw new Error('Source account not found');
      source.balance = Number(source.balance) + Number(transfer.amount);
      await manager.save(source);
    });
  }

  private writeFailureReport(jobKey: string, failures: string[]): void {
    const dir = join(process.cwd(), 'reports');
    mkdirSync(dir, { recursive: true });
    const lines = ['TransferId,IdempotencyKey,Attempt,Reason', ...failures];
    writeFileSync(join(dir, `${jobKey}-failures.csv`), lines.join('\n'), 'utf8');
  }
}
