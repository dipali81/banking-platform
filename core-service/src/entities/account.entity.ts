import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Customer } from './customer.entity';
import { Transfer } from './transfer.entity';

@Entity('accounts')
@Index('idx_accounts_customer', ['customerId'])
@Check('chk_accounts_balance_non_negative', '`balance` >= 0')
export class Account {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Customer, (customer) => customer.accounts, { nullable: false })
  @JoinColumn({ name: 'customerId' })
  customer: Customer;

  @Column()
  customerId: number;

  @Column({ length: 32, unique: true })
  accountNumber: string;

  @Column({ length: 30, default: 'SAVINGS' })
  accountType: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  balance: number;

  @Column({ length: 20, default: 'ACTIVE' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => Transfer, (transfer) => transfer.fromAccount)
  outgoing: Transfer[];

  @OneToMany(() => Transfer, (transfer) => transfer.toAccount)
  incoming: Transfer[];
}
