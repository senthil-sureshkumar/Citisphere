import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { RequestPriority, ServiceRequestStatus } from '../generated/prisma/enums';

export class CreateServiceRequestDto {
  @IsString() @IsNotEmpty() @MaxLength(80) category!: string;
  @IsString() @IsNotEmpty() @MaxLength(180) subject!: string;
  @IsString() @IsNotEmpty() @MaxLength(4000) description!: string;
  @IsOptional() @IsEnum(RequestPriority) priority: RequestPriority = RequestPriority.NORMAL;
}

export class UpdateServiceRequestDto {
  @IsEnum(ServiceRequestStatus) status!: ServiceRequestStatus;
  @IsOptional() @IsString() assigneeUserId?: string;
  @IsOptional() @IsString() @MaxLength(3000) resolutionNote?: string;
}
