import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Min } from 'class-validator';

export class CreateAccountDto {
  @IsInt() @IsNotEmpty()
  customerId!: number;

  @IsString() @IsNotEmpty()
  accountType!: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
  initialBalance!: number;
}
