import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Transfer } from './transfer.entity';
import { SettlementJob } from './settlement-job.entity';

@Entity('settlement_transactions')
@Index('idx_settlement_tx_job', ['jobId'])
@Index('idx_settlement_tx_transfer', ['transferId'])
@Unique('uq_settlement_tx_transfer_attempt', ['transferId', 'attempt'])
export class SettlementTransaction {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => SettlementJob, (job) => job.items, { nullable: false })
  @JoinColumn({ name: 'jobId' })
  job: SettlementJob;

  @Column()
  jobId: number;

  @ManyToOne(() => Transfer, (transfer) => transfer.settlementTransactions, { nullable: false })
  @JoinColumn({ name: 'transferId' })
  transfer: Transfer;

  @Column()
  transferId: number;

  @Column({ default: 0 })
  attempt: number;

  @Column({ length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
