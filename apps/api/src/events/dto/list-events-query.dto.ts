import { Type, Transform } from 'class-transformer';
import {
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_LIST_LIMIT = 50;

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Query parameters for GET /events.
 *
 * All filters (q, category, tag, from, to) compose as AND. An event
 * must match every supplied filter to be returned.
 */
export class ListEventsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIST_LIMIT)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  q?: string;

  /**
   * Category slug (e.g. "parties"). Matched case-insensitively against
   * `event_categories.slug`. Unlike `tag`, the slug must exist: a bad
   * value returns 400 with a specific message, not an empty list.
   *
   * Why 400 for a bad category but 200-empty for a bad tag:
   *   Categories are a closed, server-curated list - a client that
   *   sends an unknown slug has a bug worth surfacing.
   *   Tags are freeform user input - a search for "xyz-random-tag"
   *   that finds nothing is a legitimate, informative result.
   */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  category?: string;

  /**
   * Tag name (e.g. "afrobeats"). Matched case-insensitively against
   * stored tags, which are always lowercase (Phase 13's
   * normalizeTags). 30-char cap matches the write-side limit.
   */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(30)
  tag?: string;

  /**
   * Lower bound on the event's *start time* (inclusive).
   *
   * Accepts any ISO 8601 string:
   *   "2026-10-01"               -> 2026-10-01T00:00:00.000Z (UTC midnight)
   *   "2026-10-01T19:00:00Z"     -> exact UTC instant
   *   "2026-10-01T20:00:00+01:00"-> 19:00 UTC (Lagos 20:00)
   *
   * The value is interpreted in UTC. A client that wants "events on
   * October 1st in Lagos time" must convert that boundary to UTC
   * before sending: Lagos is UTC+1, so "2026-10-01" in Lagos is
   * "2026-09-30T23:00:00Z" in UTC. Pushing the conversion to the
   * client is correct because the client is the only party that
   * knows the user's timezone.
   *
   * The cross-field rule (from <= to) is validated in the service,
   * which is the only place both values are available at once.
   */
  @IsOptional()
  @Transform(trimString)
  @IsISO8601()
  from?: string;

  /**
   * Upper bound on the event's *start time* (inclusive).
   *
   * Same semantics as `from`. A bare date like "2026-10-31" means
   * midnight UTC on the 31st - an event starting at
   * 2026-10-31T10:00:00Z would be *excluded* by `?to=2026-10-31`.
   * To include all of October 31st, send "2026-11-01".
   *
   * This is the standard ISO 8601 interpretation ("2026-10-31" is
   * a point in time, not a day) and clients that build date pickers
   * are expected to add one day to the picked end date before
   * sending.
   */
  @IsOptional()
  @Transform(trimString)
  @IsISO8601()
  to?: string;
}
