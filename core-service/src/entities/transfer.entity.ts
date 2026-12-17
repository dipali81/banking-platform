import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Account } from './account.entity';
import { TransferAudit } from './transfer-audit.entity';
import { SettlementTransaction } from './settlement-transaction.entity';

@Entity('transfers')
@Index('idx_transfers_status_created', ['status', 'createdAt'])
@Index('idx_transfers_from', ['fromAccountId'])
@Index('idx_transfers_to', ['toAccountId'])
@Check('chk_transfers_amount_positive', '`amount` > 0')
export class Transfer {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100, unique: true })
  idempotencyKey: string;

  @ManyToOne(() => Account, { nullable: false })
  @JoinColumn({ name: 'fromAccountId' })
  fromAccount: Account;

  @Column()
  fromAccountId: number;

  @ManyToOne(() => Account, { nullable: false })
  @JoinColumn({ name: 'toAccountId' })
  toAccount: Account;

  @Column()
  toAccountId: number;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: number;

  @Column({ length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  remarks: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  failureReason: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  initiatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => TransferAudit, (audit) => audit.transfer)
  audits: TransferAudit[];

  @OneToMany(() => SettlementTransaction, (item) => item.transfer)
  settlementTransactions: SettlementTransaction[];
}
