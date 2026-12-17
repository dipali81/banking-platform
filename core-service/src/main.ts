import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.GRPC,
    options: {
      package: 'banking',
      protoPath: join(__dirname, '..', '..', 'proto', 'banking.proto'),
      url: process.env.GRPC_URL || '0.0.0.0:50051',
    },
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen();
  console.log(`Core gRPC service running on ${process.env.GRPC_URL || '0.0.0.0:50051'}`);
}
bootstrap();
