import { Transform, Type } from 'class-transformer';
import {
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
 * All filters (q, category, tag) compose as AND. An event must match
 * every supplied filter to be returned.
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
}
