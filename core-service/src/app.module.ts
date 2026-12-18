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
import { ObservabilityModule } from './common/observability.module';
import { validateEnv } from './common/env.validation';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ObservabilityModule,
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'mysql' as const,
        host: cfg.get('DB_HOST', 'localhost'),
        port: parseInt(cfg.get('DB_PORT', '3306'), 10),
        username: cfg.get('DB_USER', 'root'),
        password: cfg.get<string>('DB_PASSWORD', ''),
        database: cfg.get<string>('DB_NAME', 'banking_platform'),
        entities: [Customer, Account, Transfer, TransferAudit, SettlementJob, SettlementTransaction],
        // Production safety: never auto-sync schema. Use migrations/schema.sql.
        synchronize: cfg.get('DB_SYNCHRONIZE', 'false') === 'true',
        migrationsRun: cfg.get('DB_MIGRATIONS_RUN', 'false') === 'true',
        logging: cfg.get('DB_LOGGING', 'false') === 'true',
        retryAttempts: Number(cfg.get('DB_RETRY_ATTEMPTS', '5')),
        retryDelay: Number(cfg.get('DB_RETRY_DELAY_MS', '2000')),
        connectTimeout: Number(cfg.get('DB_CONNECT_TIMEOUT_MS', '10000')),
        extra: {
          allowPublicKeyRetrieval: cfg.get('DB_ALLOW_PUBLIC_KEY_RETRIEVAL', 'false') === 'true',
          connectionLimit: Number(cfg.get('DB_POOL_SIZE', '10')),
          waitForConnections: true,
          queueLimit: 0,
        },
      }),
    }),
    HealthModule,
    CustomersModule,
    AccountsModule,
    TransfersModule,
    StatementsModule,
    SearchModule,
    SettlementModule,
  ],
})
export class AppModule {}
