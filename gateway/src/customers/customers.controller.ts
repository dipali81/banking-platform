import { Body, Controller, Get, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CustomerGrpcService } from '../grpc/grpc.interfaces';
import { CreateCustomerDto, FindCustomersDto } from './customer.dto';

@ApiTags('customers')
@ApiBearerAuth('JWT')
@Controller('customers')
@UseGuards(JwtAuthGuard)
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
