import { IsBase64, IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { DocumentCategory, LifecycleType, TaskStatus } from '../generated/prisma/enums';

export class CreateDocumentDto {
  @IsOptional() @IsString() employeeId?: string;
  @IsEnum(DocumentCategory) category!: DocumentCategory;
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(180) fileName!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) contentType!: string;
  @IsString() @IsBase64() contentBase64!: string;
}

export class CreateLifecyclePlanDto {
  @IsString() @IsNotEmpty() employeeId!: string;
  @IsEnum(LifecycleType) type!: LifecycleType;
  @IsDateString() targetDate!: string;
}

export class UpdateLifecycleTaskDto {
  @IsEnum(TaskStatus) status!: TaskStatus;
}

export class AttendanceNoteDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AttendanceRangeDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
