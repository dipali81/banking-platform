import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Observable, Subscription } from 'rxjs';
import { requestContext } from './request-context';

/** Propagates the gateway x-request-id through every gRPC handler. */
@Injectable()
export class GrpcContextInterceptor implements NestInterceptor {
  private readonly logger = new Logger('GrpcRequest');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const rpcContext: any = context.switchToRpc().getContext();
    const metadata: any = rpcContext?.metadata ?? rpcContext;
    const raw = typeof metadata?.get === 'function'
      ? metadata.get('x-request-id')
      : metadata?.['x-request-id'];
    const incoming = Array.isArray(raw) ? raw[0] : raw;
    const requestId = typeof incoming === 'string' && incoming.trim() ? incoming.trim() : randomUUID();

    return new Observable((subscriber) => {
      let subscription: Subscription | undefined;
      requestContext.run({ requestId }, () => {
        const handler = `${context.getClass().name}.${context.getHandler().name}`;
        this.logger.log(`gRPC ${handler} requestId=${requestId}`);
        subscription = next.handle().subscribe(subscriber);
      });
      return () => subscription?.unsubscribe();
    });
  }
}
