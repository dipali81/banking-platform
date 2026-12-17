import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Customer } from '../entities/customer.entity';
import { endOfDay, startOfDay } from '../common/date-range.util';
import { CreateCustomerDto, FindCustomersDto } from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer) private readonly repo: Repository<Customer>,
  ) {}

  async create(dto: CreateCustomerDto): Promise<Customer> {
    const existing = await this.repo.findOne({ where: { email: dto.email } });
    if (existing) throw new BadRequestException('Email already exists');
    return this.repo.save(this.repo.create({ ...dto, status: dto.status || 'ACTIVE' }));
  }

  async findAll(dto: FindCustomersDto): Promise<{ data: Customer[]; total: number; page: number; limit: number }> {
    const qb = this.repo.createQueryBuilder('c');
    this.applyFilters(qb, dto);
    const allowedSort = ['id', 'name', 'email', 'mobile', 'city', 'state', 'status', 'createdAt'];
    const sortBy = allowedSort.includes(dto.sortBy || '') ? dto.sortBy : 'createdAt';
    const sortOrder = dto.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy(`c.${sortBy}`, sortOrder)
      .skip(((dto.page || 1) - 1) * (dto.limit || 10))
      .take(dto.limit || 10);
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page: dto.page || 1, limit: dto.limit || 10 };
  }

  private applyFilters(qb: SelectQueryBuilder<Customer>, dto: FindCustomersDto): void {
    if (dto.name) qb.andWhere('LOWER(c.name) LIKE LOWER(:name)', { name: `%${dto.name}%` });
    if (dto.mobile) qb.andWhere('c.mobile LIKE :mobile', { mobile: `%${dto.mobile}%` });
    if (dto.city) qb.andWhere('LOWER(c.city) LIKE LOWER(:city)', { city: `%${dto.city}%` });
    if (dto.state) qb.andWhere('LOWER(c.state) LIKE LOWER(:state)', { state: `%${dto.state}%` });
    if (dto.status) qb.andWhere('c.status = :status', { status: dto.status });
    const fromDate = startOfDay(dto.fromDate);
    const toDate = endOfDay(dto.toDate);
    if (fromDate) qb.andWhere('c.createdAt >= :fromDate', { fromDate });
    if (toDate) qb.andWhere('c.createdAt <= :toDate', { toDate });
  }
}
