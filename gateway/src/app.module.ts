import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AuthModule } from './auth/auth.module';
import { CustomersController } from './customers/customers.controller';
import { AccountsController } from './accounts/accounts.controller';
import { TransfersController } from './transfers/transfers.controller';
import { StatementsController } from './statements/statements.controller';
import { SearchController } from './search/search.controller';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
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
  ],
})
export class AppModule {}
