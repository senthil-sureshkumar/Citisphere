import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateShiftDto {
  @IsString() @IsNotEmpty() @MaxLength(60) name!: string;
  @Matches(CLOCK, { message: 'start must be a 24-hour time such as 09:30' }) start!: string;
  @Matches(CLOCK, { message: 'end must be a 24-hour time such as 18:00' }) end!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(120) graceMinutes?: number;
}

export class UpdateShiftDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60) name?: string;
  @IsOptional() @Matches(CLOCK, { message: 'start must be a 24-hour time such as 09:30' }) start?: string;
  @IsOptional() @Matches(CLOCK, { message: 'end must be a 24-hour time such as 18:00' }) end?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(120) graceMinutes?: number;
}

export class AssignShiftDto {
  /** The shift to give these employees, or null to remove their shift. */
  @IsOptional() @IsString() shiftId?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsString({ each: true }) employeeIds!: string[];
}
