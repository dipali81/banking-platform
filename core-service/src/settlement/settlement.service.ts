import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { Repository } from 'typeorm';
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
  ) {}

  @Cron('0 1 * * *', { timeZone: 'Asia/Kolkata' })
  async handleCron(): Promise<void> {
    this.logger.log('Daily settlement processor started');
    await this.process();
  }

  async process(batchSize = 100): Promise<SettlementJob> {
    const runDate = new Date();
    const jobKey = `settlement-${runDate.toISOString().slice(0, 10)}`;
    const existing = await this.jobs.findOne({ where: { jobKey } });
    if (existing) return existing;

    const job = await this.jobs.save(
      this.jobs.create({ jobKey, runDate, status: 'RUNNING', total: 0, succeeded: 0, failed: 0 }),
    );

    const candidates = await this.transfers
      .createQueryBuilder('t')
      .leftJoin('t.settlementTransactions', 'st')
      .where('t.status IN (:...statuses)', { statuses: ['PENDING', 'FAILED'] })
      .groupBy('t.id')
      .having('COUNT(st.id) < :maxAttempts', { maxAttempts: SettlementService.MAX_ATTEMPTS })
      .orderBy('t.createdAt', 'ASC')
      .take(batchSize)
      .getMany();

    const failures: string[] = [];
    let succeeded = 0;
    let failed = 0;

    for (const transfer of candidates) {
      const attempt = (await this.items.count({ where: { transferId: transfer.id } })) + 1;
      const simulateFailure = (transfer.remarks || '').toUpperCase().includes('FAIL');

      if (simulateFailure) {
        failed++;
        const reason = `Simulated settlement failure (attempt ${attempt}/${SettlementService.MAX_ATTEMPTS})`;
        await this.items.save(
          this.items.create({ jobId: job.id, transferId: transfer.id, attempt, status: 'FAILED', error: reason }),
        );
        await this.audits.save(
          this.audits.create({ transferId: transfer.id, action: 'SETTLEMENT_FAILED', detail: reason }),
        );
        await this.transfers.update(transfer.id, {
          status: attempt >= SettlementService.MAX_ATTEMPTS ? 'FAILED_PERMANENT' : 'FAILED',
          failureReason: reason,
        });
        failures.push(`${transfer.id},${transfer.idempotencyKey},${attempt},${reason}`);
      } else {
        succeeded++;
        await this.items.save(
          this.items.create({ jobId: job.id, transferId: transfer.id, attempt, status: 'SUCCESS', error: null }),
        );
        await this.audits.save(
          this.audits.create({ transferId: transfer.id, action: 'SETTLEMENT_SUCCESS', detail: `Settled on attempt ${attempt}` }),
        );
        await this.transfers.update(transfer.id, { status: 'SETTLED', failureReason: null });
      }
    }

    job.total = candidates.length;
    job.succeeded = succeeded;
    job.failed = failed;
    job.status = 'COMPLETED';
    await this.jobs.save(job);
    this.writeFailureReport(jobKey, failures);
    this.logger.log(`Settlement ${jobKey}: total=${job.total}, succeeded=${succeeded}, failed=${failed}`);
    return job;
  }

  private writeFailureReport(jobKey: string, failures: string[]): void {
    const dir = join(process.cwd(), 'reports');
    mkdirSync(dir, { recursive: true });
    const lines = ['TransferId,IdempotencyKey,Attempt,Reason', ...failures];
    writeFileSync(join(dir, `${jobKey}-failures.csv`), lines.join('\n'), 'utf8');
  }
}
