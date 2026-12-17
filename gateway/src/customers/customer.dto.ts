import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsMobilePhone, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCustomerDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  name!: string;
  @IsEmail() @IsNotEmpty() @MaxLength(160)
  email!: string;
  @IsMobilePhone('en-IN') @IsNotEmpty()
  mobile!: string;
  @IsString() @IsNotEmpty() @MaxLength(100)
  city!: string;
  @IsString() @IsNotEmpty() @MaxLength(100)
  state!: string;
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE'])
  status?: string;
}

export class FindCustomersDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() mobile?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() fromDate?: string;
  @IsOptional() @IsString() toDate?: string;
  @IsOptional() @Type(() => Number) @IsInt() page = 1;
  @IsOptional() @Type(() => Number) @IsInt() limit = 10;
  @IsOptional() @IsString() sortBy = 'createdAt';
  @IsOptional() @IsString() sortOrder: 'ASC' | 'DESC' = 'DESC';
}
