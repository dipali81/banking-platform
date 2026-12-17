import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { TransfersService } from './transfers.service';
import { GetTransferDto } from './dto/transfer.dto';
import { Transfer } from '../entities/transfer.entity';

@Controller()
export class TransfersController {
  constructor(private readonly service: TransfersService) {}

  @GrpcMethod('TransferService', 'CreateTransfer')
  async create(dto: any): Promise<Record<string, unknown>> {
    return this.serialize(await this.service.create(dto));
  }

  @GrpcMethod('TransferService', 'GetTransfer')
  async get(dto: GetTransferDto): Promise<Record<string, unknown>> {
    return this.serialize(await this.service.findOne(dto.id));
  }

  private serialize(t: Transfer): Record<string, unknown> {
    return {
      id: t.id,
      idempotencyKey: t.idempotencyKey,
      fromAccountId: t.fromAccountId,
      toAccountId: t.toAccountId,
      amount: Number(t.amount),
      status: t.status,
      remarks: t.remarks ?? '',
      failureReason: t.failureReason ?? '',
      initiatedBy: t.initiatedBy ?? '',
      createdAt: new Date(t.createdAt).toISOString(),
      updatedAt: new Date(t.updatedAt).toISOString(),
    };
  }
}
