import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ExpenseStatus } from '../generated/prisma/enums';

export class CreateAssetDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{2,40}$/) assetTag!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(120) serialNumber?: string;
}
export class AssignAssetDto {
  @IsString() employeeId!: string;
}
export class ReturnAssetDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class CreateExpenseDto {
  @IsString() @IsNotEmpty() @MaxLength(80) category!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000000) amount!: number;
  @IsOptional() @IsString() @Matches(/^[A-Za-z]{3}$/) currency = 'INR';
  @IsDateString() incurredOn!: string;
  @IsString() @IsNotEmpty() @MaxLength(1000) description!: string;
}
export class DecideExpenseDto {
  @IsEnum(ExpenseStatus) status!: 'APPROVED' | 'REJECTED';
  @IsString() @IsNotEmpty() @MaxLength(500) note!: string;
}
