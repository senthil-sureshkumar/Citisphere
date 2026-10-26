import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBase64,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DocumentCategory, LifecycleType, TaskStatus } from '../generated/prisma/enums';

export class CreateDocumentDto {
  @IsOptional() @IsString() employeeId?: string;
  @IsEnum(DocumentCategory) category!: DocumentCategory;
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(180) @Matches(/^[^\\/\x00-\x1f\x7f]+$/) fileName!: string;
  @IsString()
  @Matches(
    /^(application\/pdf|image\/(png|jpeg)|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/,
  )
  contentType!: string;
  @IsString() @IsBase64() @MaxLength(33_400_000) contentBase64!: string;
}

export class UpdateProfilePhotoDto {
  @IsString() @IsNotEmpty() @MaxLength(180) @Matches(/^[^\\/\x00-\x1f\x7f]+$/) fileName!: string;
  @IsString() @Matches(/^image\/(png|jpeg)$/) contentType!: string;
  @IsString() @IsBase64() @MaxLength(6_700_000) contentBase64!: string;
}

export class CreateLifecyclePlanDto {
  @IsString() @IsNotEmpty() employeeId!: string;
  @IsEnum(LifecycleType) type!: LifecycleType;
  @IsDateString() targetDate!: string;
  @IsOptional() @IsString() templateId?: string;
}

export class LifecycleTemplateTaskDto {
  @IsString() @IsNotEmpty() @MaxLength(160) title!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsInt() @Min(-90) @Max(365) offsetDays = 0;
}

export class CreateLifecycleTemplateDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{2,30}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsEnum(LifecycleType) type!: LifecycleType;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => LifecycleTemplateTaskDto)
  tasks!: LifecycleTemplateTaskDto[];
}

export class UpdateLifecycleTemplateDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class UpdateLifecycleTaskDto {
  @IsEnum(TaskStatus) status!: TaskStatus;
}

export class AttendanceNoteDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AdjustAttendanceDto {
  @IsDateString() checkInAt!: string;
  @IsDateString() checkOutAt!: string;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class AttendanceRangeDto {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
