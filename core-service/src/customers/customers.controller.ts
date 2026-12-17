import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, FindCustomersDto } from './dto/customer.dto';
import { Customer } from '../entities/customer.entity';

@Controller()
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @GrpcMethod('CustomerService', 'CreateCustomer')
  async create(dto: CreateCustomerDto): Promise<Record<string, unknown>> {
    return this.serialize(await this.service.create(dto));
  }

  @GrpcMethod('CustomerService', 'FindCustomers')
  async find(dto: FindCustomersDto): Promise<{ data: Record<string, unknown>[]; total: number; page: number; limit: number }> {
    const result = await this.service.findAll(dto as FindCustomersDto);
    return { ...result, data: result.data.map((item) => this.serialize(item)) };
  }

  private serialize(c: Customer): Record<string, unknown> {
    return {
      id: c.id,
      name: c.name,
      email: c.email,
      mobile: c.mobile,
      city: c.city,
      state: c.state,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
    };
  }
}
