import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { join } from 'path';
import { AuthModule } from './auth/auth.module';
import { CommonModule } from './common/common.module';
import { ObservabilityModule } from './common/observability.module';
import { RequestContextMiddleware } from './common/request-context.middleware';
import { validateEnv } from './common/env.validation';
import { MetricsController } from './metrics/metrics.controller';
import { CustomersController } from './customers/customers.controller';
import { AccountsController } from './accounts/accounts.controller';
import { TransfersController } from './transfers/transfers.controller';
import { StatementsController } from './statements/statements.controller';
import { SearchController } from './search/search.controller';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    ObservabilityModule,
    CommonModule,
    ClientsModule.registerAsync([
      {
        name: 'BANKING_PACKAGE',
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (cfg: ConfigService) => ({
          transport: Transport.GRPC,
          options: {
            package: 'banking',
            protoPath: join(__dirname, '..', '..', 'proto', 'banking.proto'),
            url: cfg.get('CORE_GRPC_URL', 'localhost:50051'),
            loader: {
              keepCase: true,
              longs: String,
              enums: String,
              defaults: true,
              oneofs: true,
            },
            keepalive: {
              keepaliveTimeMs: 10_000,
              keepaliveTimeoutMs: 5_000,
              keepalivePermitWithoutCalls: 1,
            },
            maxReceiveMessageLength: 2 * 1024 * 1024,
            maxSendMessageLength: 2 * 1024 * 1024,
          },
        }),
      },
    ]),
    AuthModule,
  ],
  controllers: [
    HealthController,
    CustomersController,
    AccountsController,
    TransfersController,
    StatementsController,
    SearchController,
    MetricsController,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
