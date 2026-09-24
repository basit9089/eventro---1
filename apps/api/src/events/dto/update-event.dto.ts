import { EventVisibility } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { IsIanaTimezone } from './validators/is-iana-timezone.validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Shape of the request body for PATCH /events/:id.
 *
 * Every field is optional; the service applies only the fields that
 * are present. Fields deliberately NOT here, and why:
 *
 *   - `id`, `code`, `hostId`, `createdAt`, `updatedAt`
 *       Immutable. `code` is the shareable identifier on printed
 *       materials and QR codes; `hostId` reassignment is not a
 *       feature and would break the ownership model.
 *
 *   - `status`
 *       Status changes go through dedicated endpoints
 *       (`POST /events/:id/publish`) that enforce their own rules.
 *       A generic PATCH that accepted `status` would allow the
 *       frontend to skip those rules.
 *
 * Sending any of the fields above is rejected with 400 by the global
 * ValidationPipe's `forbidNonWhitelisted` option.
 *
 * No cross-field validators here (e.g. `endAt > startAt`). The
 * service performs that check after merging the patch with the
 * existing row, which is the only place both values are known.
 */
export class UpdateEventDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(10)
  @MaxLength(20_000)
  description?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsISO8601()
  startAt?: string;

  @IsOptional()
  @IsISO8601()
  endAt?: string;

  @IsOptional()
  @IsIanaTimezone()
  timezone?: string;

  @IsOptional()
  @Transform(trimString)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  coverImageUrl?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  tags?: string[];

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  venueName?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @IsOptional()
  @IsEnum(EventVisibility)
  visibility?: EventVisibility;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  minimumAge?: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(5_000)
  rules?: string;
}
