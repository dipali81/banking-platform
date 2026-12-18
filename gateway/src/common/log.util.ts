import { Logger } from '@nestjs/common';

export function logError(logger: Logger, message: string, error: unknown): void {
  if (error instanceof Error) {
    logger.error(`${message}: ${error.message}`, error.stack);
  } else {
    logger.error(`${message}: ${String(error)}`);
  }
}
