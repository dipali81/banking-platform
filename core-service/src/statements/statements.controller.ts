import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { StatementsService } from './statements.service';
import { GetStatementDto } from './dto/statement.dto';

@Controller()
export class StatementsController {
  constructor(private readonly service: StatementsService) {}

  @GrpcMethod('StatementService', 'GetStatement')
  get(dto: GetStatementDto) {
    return this.service.getStatement(dto);
  }
}
