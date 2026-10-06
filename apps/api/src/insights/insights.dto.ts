import { IsDateString, IsOptional } from 'class-validator';

export class WorkforceAnalyticsRangeDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
