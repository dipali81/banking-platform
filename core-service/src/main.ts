import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AppModule } from './app.module';
import { JsonLoggerService } from './common/json-logger.service';

async function bootstrap() {
  const logger = new Logger('CoreBootstrap');
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.GRPC,
    options: {
      package: 'banking',
      protoPath: join(__dirname, '..', '..', 'proto', 'banking.proto'),
      url: process.env.GRPC_URL || '0.0.0.0:50051',
      // Give in-flight gRPC handlers a bounded window to finish on shutdown.
      gracefulShutdown: true,
    },
    bufferLogs: true,
  });
  app.useLogger(new JsonLoggerService());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableShutdownHooks();

  const shutdownTimeoutMs = Number(process.env.SHUTDOWN_TIMEOUT_MS || 10000);
  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    logger.log(`Received ${signal}. Starting graceful shutdown...`);
    const forceExit = setTimeout(() => {
      logger.error(`Graceful shutdown timed out after ${shutdownTimeoutMs}ms. Forcing exit.`);
      process.exit(1);
    }, shutdownTimeoutMs);
    forceExit.unref();

    try {
      await app.close(); // stops gRPC server, then runs OnModuleDestroy/BeforeApplicationShutdown hooks
      clearTimeout(forceExit);
      logger.log('Core service shutdown complete.');
      process.exit(0);
    } catch (error) {
      clearTimeout(forceExit);
      logger.error('Error during core service shutdown', error instanceof Error ? error.stack : String(error));
      process.exit(1);
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen();
  logger.log(`Core gRPC service running on ${process.env.GRPC_URL || '0.0.0.0:50051'}`);
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Core service failed to start', error);
  process.exit(1);
});
