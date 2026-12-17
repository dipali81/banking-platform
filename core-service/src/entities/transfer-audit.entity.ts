import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Transfer } from './transfer.entity';

@Entity('transfer_audit')
export class TransferAudit {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Transfer, (transfer) => transfer.audits, { nullable: false })
  @JoinColumn({ name: 'transferId' })
  transfer: Transfer;

  @Column()
  transferId: number;

  @Column({ length: 40 })
  action: string;

  @Column({ type: 'text', nullable: true })
  detail: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
