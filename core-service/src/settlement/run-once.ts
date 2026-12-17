import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { SettlementService } from './settlement.service';

async function runOnce(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const job = await app.get(SettlementService).process();
    console.log(`Settlement run complete: ${job.jobKey} (${job.succeeded} succeeded, ${job.failed} failed)`);
  } finally {
    await app.close();
  }
}

runOnce().catch((error) => {
  console.error(error);
  process.exit(1);
});
