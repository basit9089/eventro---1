import { Type, Transform } from 'class-transformer';
import {
  IsISO8601,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_LIST_LIMIT = 50;

/**
 * Radius bounds in metres. A caller that omits `radius` gets the
 * default; one that supplies a value gets validation.
 *
 * The default (50 km) covers a metro area. The cap (500 km) is a
 * safety net: beyond that, "nearby" is meaningless and the query
 * would degenerate into a full-table scan returning most of the
 * platform. Both are product constants, not implementation details,
 * so they live next to the DTO they parameterize.
 */
export const DEFAULT_NEARBY_RADIUS_METERS = 50_000;
export const MAX_NEARBY_RADIUS_METERS = 500_000;

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Query parameters for GET /events.
 *
 * All filters (q, category, tag, from, to, lat, lng, radius) compose
 * as AND. An event must match every supplied filter to be returned.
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

  /**
   * Reference latitude for a "nearby" query. WGS84, decimal degrees.
   *
   * MUST be supplied together with `lng`. Supplying one without the
   * other returns 400 - the service checks this in resolveFilters,
   * because class-validator has no clean way to express a mutual
   * dependency between two optional fields.
   */
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  /**
   * Reference longitude. See `lat`.
   */
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  /**
   * Radius in metres. Only meaningful when `lat` and `lng` are
   * supplied; supplying it alone returns 400.
   *
   * The 100 m lower bound is arbitrary but sensible: a caller asking
   * for events within 50 m of a point is almost certainly testing,
   * and the constraint keeps a pathological tiny value from being a
   * slow path (PostGIS still has to traverse the index).
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(MAX_NEARBY_RADIUS_METERS)
  radius?: number;
}
