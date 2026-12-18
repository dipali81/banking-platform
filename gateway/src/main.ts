import 'dotenv/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { JsonLoggerService } from './common/json-logger.service';

async function bootstrap() {
  const logger = new Logger('GatewayBootstrap');
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(new JsonLoggerService());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('Banking Platform API')
    .setDescription('REST gateway for the NestJS gRPC banking microservices platform')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  const port = Number(process.env.PORT || 3000);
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
      await app.close(); // stops accepting new HTTP requests, then runs Nest lifecycle hooks
      clearTimeout(forceExit);
      logger.log('Gateway shutdown complete.');
      process.exit(0);
    } catch (error) {
      clearTimeout(forceExit);
      logger.error('Error during gateway shutdown', error instanceof Error ? error.stack : String(error));
      process.exit(1);
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen(port);
  logger.log(`Gateway running on http://localhost:${port}`);
  logger.log(`Swagger UI at http://localhost:${port}/api`);
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Gateway failed to start', error);
  process.exit(1);
});
