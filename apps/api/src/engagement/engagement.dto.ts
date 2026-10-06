import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { EngagementPulseStatus } from '../generated/prisma/enums';
export class CreatePulseDto {
  @IsString() @IsNotEmpty() @MaxLength(160) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(500) question!: string;
  @IsDateString() opensAt!: string;
  @IsDateString() closesAt!: string;
  @IsOptional() @IsInt() @Min(3) @Max(50) minimumResponses = 3;
}
export class UpdatePulseDto {
  @IsEnum(EngagementPulseStatus) status!: EngagementPulseStatus;
}
export class RespondPulseDto {
  @IsInt() @Min(1) @Max(5) score!: number;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}
