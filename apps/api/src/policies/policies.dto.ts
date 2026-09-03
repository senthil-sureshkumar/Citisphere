import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
export class CreatePolicyDto {
  @IsString() @Matches(/^[A-Z0-9_-]{2,30}$/) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(180) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(500) summary!: string;
  @IsString() @IsNotEmpty() @MaxLength(30000) content!: string;
  @IsOptional() @IsBoolean() requiresAcknowledgement = true;
}
