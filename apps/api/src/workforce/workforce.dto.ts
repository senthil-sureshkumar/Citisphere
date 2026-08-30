import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DocumentCategory, LifecycleType, TaskStatus } from '../generated/prisma/enums';

export class CreateDocumentDto {
  @IsOptional() @IsString() employeeId?: string;
  @IsEnum(DocumentCategory) category!: DocumentCategory;
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(180) fileName!: string;
  @IsString() @IsNotEmpty() @MaxLength(300) storageKey!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) contentType!: string;
  @IsInt() @Min(1) @Max(25_000_000) sizeBytes!: number;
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
