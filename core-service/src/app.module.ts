import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { CustomersModule } from './customers/customers.module';
import { AccountsModule } from './accounts/accounts.module';
import { TransfersModule } from './transfers/transfers.module';
import { StatementsModule } from './statements/statements.module';
import { SearchModule } from './search/search.module';
import { SettlementModule } from './settlement/settlement.module';
import { Customer } from './entities/customer.entity';
import { Account } from './entities/account.entity';
import { Transfer } from './entities/transfer.entity';
import { TransferAudit } from './entities/transfer-audit.entity';
import { SettlementJob } from './entities/settlement-job.entity';
import { SettlementTransaction } from './entities/settlement-transaction.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'mysql',
        host: cfg.get('DB_HOST', 'localhost'),
        port: parseInt(cfg.get('DB_PORT', '3306'), 10),
        username: cfg.get('DB_USER', 'root'),
        password: cfg.get('DB_PASSWORD', ''),
        database: cfg.get('DB_NAME', 'banking_platform'),
        entities: [Customer, Account, Transfer, TransferAudit, SettlementJob, SettlementTransaction],
        synchronize: true, // dev convenience; migrations recommended for prod
        logging: false,
      }),
    }),
    CustomersModule,
    AccountsModule,
    TransfersModule,
    StatementsModule,
    SearchModule,
    SettlementModule,
  ],
})
export class AppModule {}
