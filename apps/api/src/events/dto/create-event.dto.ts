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

/**
 * Trim helper for string fields.
 *
 * Runs BEFORE validation (class-transformer runs transforms first),
 * so `@MinLength(3)` on `title` checks the trimmed value. Without
 * this, a title of "   " would pass a raw length check and then
 * become "" in the database.
 */
const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Shape of the request body for POST /events.
 *
 * Fields map to §10 of the spec. Notably:
 *   - `hostId` is NOT here. It is taken from the authenticated user
 *     (see EventsController). A client sending `hostId` in the body
 *     gets a 400 from the global ValidationPipe's forbidNonWhitelisted.
 *   - `status` is NOT here. New events are always DRAFT.
 *   - `latitude`/`longitude` are accepted as plain numbers. Phase 21
 *     (PostGIS) adds a derived geography column populated by a
 *     trigger, so the DTO shape does not change.
 */
export class CreateEventDto {
  // ---- Core content --------------------------------------------------

  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(150) // Matches the VarChar(150) column from Phase 11.
  title!: string;

  @Transform(trimString)
  @IsString()
  @MinLength(10)
  @MaxLength(20_000)
  description!: string;

  @IsUUID()
  categoryId!: string;

  // ---- Schedule ------------------------------------------------------

  // ISO 8601 date-time string. The client sends UTC ("...Z") and the
  // event's own timezone is sent separately below.
  @IsISO8601()
  startAt!: string;

  // ISO 8601 here; the "endAt must be after startAt" rule is checked
  // in EventsService, where the same code can validate both create
  // and update (on update, we must merge the patch with the existing
  // row before comparing).
  @IsISO8601()
  endAt!: string;

  // IANA identifier (e.g. "Africa/Lagos"). Validated against Node's
  // built-in database, so no hardcoded list.
  @IsIanaTimezone()
  timezone!: string;

  // ---- Media ---------------------------------------------------------

  // Full URL to a cover image. HTTPS only.
  //
  // A later phase replaces this with an S3 "upload then attach" flow;
  // for now, accepting a URL is the simplest thing that works and
  // keeps Phase 13 focused on the event model itself.
  @IsOptional()
  @Transform(trimString)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  coverImageUrl?: string;

  // Free-form tags. Normalisation (lowercase, trim, dedupe) happens
  // in EventsService.normalizeTags() - the DTO only bounds the input
  // so a malicious client cannot send 10,000 tags.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  tags?: string[];

  // ---- Location ------------------------------------------------------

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

  // class-validator's built-in latitude/longitude range checks:
  // latitude -90..90, longitude -180..180.
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  // ---- Policy --------------------------------------------------------

  // Public / Private / Unlisted (§11). Defaults to PUBLIC via the
  // database column. Private and Unlisted are enforced by the
  // backend in later phases - this phase only records the choice.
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
