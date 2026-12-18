import { Injectable, LoggerService } from '@nestjs/common';
import { getRequestId } from './request-context';

/** Single-line JSON logs with correlation IDs propagated from the gateway. */
@Injectable()
export class JsonLoggerService implements LoggerService {
  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.write('error', message, context, trace);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  fatal(message: unknown, trace?: string, context?: string): void {
    this.write('fatal', message, context, trace);
  }

  private write(level: string, message: unknown, context?: string, trace?: string): void {
    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      service: process.env.SERVICE_NAME || 'core-service',
      context: context || 'Application',
      requestId: getRequestId() || null,
      message: message instanceof Error ? message.message : typeof message === 'string' ? message : JSON.stringify(message),
    };
    if (trace) entry.stack = trace;
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  }
}
