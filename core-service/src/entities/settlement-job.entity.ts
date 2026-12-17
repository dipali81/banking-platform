import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { SettlementTransaction } from './settlement-transaction.entity';

@Entity('settlement_jobs')
export class SettlementJob {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 30, unique: true })
  jobKey: string;

  @Column({ type: 'datetime' })
  runDate: Date;

  @Column({ length: 20, default: 'RUNNING' })
  status: string;

  @Column({ default: 0 })
  total: number;

  @Column({ default: 0 })
  succeeded: number;

  @Column({ default: 0 })
  failed: number;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => SettlementTransaction, (item) => item.job)
  items: SettlementTransaction[];
}
