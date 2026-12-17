import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';

export class CreateTransferDto {
  @IsString() @IsNotEmpty()
  idempotencyKey!: string;

  @IsInt() @IsNotEmpty()
  fromAccountId!: number;

  @IsInt() @IsNotEmpty()
  toAccountId!: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()
  amount!: number;

  @IsOptional() @IsString()
  remarks?: string;

  @IsOptional() @IsString()
  initiatedBy?: string;
}

export class GetTransferDto {
  @IsInt() @IsNotEmpty()
  id!: number;
}
