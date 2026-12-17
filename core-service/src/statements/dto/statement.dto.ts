import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetStatementDto {
  @IsInt() @IsNotEmpty()
  accountId!: number;

  @IsOptional() @IsString()
  fromDate?: string;

  @IsOptional() @IsString()
  toDate?: string;

  @IsOptional() @IsIn(['CREDIT', 'DEBIT', 'ALL'])
  type: 'CREDIT' | 'DEBIT' | 'ALL' = 'ALL';

  @IsOptional() @IsInt()
  page = 1;

  @IsOptional() @IsInt()
  limit = 20;

  @IsOptional() @IsIn(['JSON', 'CSV', 'PDF'])
  format: 'JSON' | 'CSV' | 'PDF' = 'JSON';
}
