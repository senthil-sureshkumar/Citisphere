import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsIn, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class PayrollItemDto {
  @IsString() employeeId!: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) basePay!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) allowances!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) deductions!: number;
}

export class CreatePayrollRunDto {
  @IsDateString() periodStart!: string;
  @IsDateString() periodEnd!: string;
  @IsDateString() payDate!: string;
  @IsOptional() @IsString() currency?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => PayrollItemDto) items!: PayrollItemDto[];
}

export class UpdatePayrollStatusDto {
  @IsIn(['DRAFT', 'VALIDATING', 'READY', 'APPROVED', 'PAID']) status!: 'DRAFT' | 'VALIDATING' | 'READY' | 'APPROVED' | 'PAID';
}
