import { Body, Controller, Get, Inject, Post, Query } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { CustomerGrpcService } from '../grpc/grpc.interfaces';
import { CreateCustomerDto, FindCustomersDto } from './customer.dto';

@Controller('customers')
export class CustomersController {
  private readonly customers: CustomerGrpcService;

  constructor(@Inject('BANKING_PACKAGE') client: ClientGrpc) {
    this.customers = client.getService<CustomerGrpcService>('CustomerService');
  }

  @Post()
  create(@Body() dto: CreateCustomerDto) {
    return lastValueFrom(this.customers.createCustomer(dto));
  }

  @Get()
  findAll(@Query() dto: FindCustomersDto) {
    return lastValueFrom(this.customers.findCustomers(dto));
  }
}
