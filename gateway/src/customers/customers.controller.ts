import { Body, Controller, Get, Inject, OnModuleInit, Post, Query, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GrpcClientService } from '../common/grpc-client.service';
import { CustomerGrpcService } from '../grpc/grpc.interfaces';
import { CreateCustomerDto, FindCustomersDto } from './customer.dto';

@ApiTags('customers')
@ApiBearerAuth('JWT')
@Controller('customers')
@UseGuards(JwtAuthGuard)
export class CustomersController implements OnModuleInit {
  private customers!: CustomerGrpcService;

  constructor(
    @Inject('BANKING_PACKAGE') private readonly client: ClientGrpc,
    private readonly grpc: GrpcClientService,
  ) {}

  onModuleInit() {
    this.customers = this.client.getService<CustomerGrpcService>('CustomerService');
  }

  @Post()
  create(@Body() dto: CreateCustomerDto) {
    return this.grpc.call(
      this.customers.createCustomer(dto, this.grpc.metadata(), this.grpc.callOptions()),
      'CustomerService.CreateCustomer',
    );
  }

  @Get()
  findAll(@Query() dto: FindCustomersDto) {
    return this.grpc.call(
      this.customers.findCustomers(dto, this.grpc.metadata(), this.grpc.callOptions()),
      'CustomerService.FindCustomers',
    );
  }
}
