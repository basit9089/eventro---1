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

/**
 * Trim leading and trailing whitespace from string inputs.
 * Runs before validation, so @MaxLength sees the trimmed value.
 */
const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Query parameters for GET /events.
 */
export class ListEventsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIST_LIMIT)
  limit?: number;

  /**
   * Opaque pagination token. See Phase 17.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string;

  /**
   * Free-text search query.
   *
   * When present and non-empty, results are restricted to events whose
   * search vector matches. Uses Postgres `websearch_to_tsquery`, which
   * understands:
   *
   *   "afrobeats lagos"       both terms must match (AND)
   *   '"live band"'           exact phrase
   *   "afrobeats -cover"      afrobeats, but not cover
   *   "afrobeats or amapiano" either term
   *
   * 200 characters is a generous upper bound for a search box; the
   * frontend should cap it lower (typically 100).
   *
   * An empty string (or a string of only whitespace) is treated as
   * "no search" - the request returns the normal discovery list.
   * This is friendlier than rejecting it, and it matches what a user
   * expects when they clear the search box.
   */
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  q?: string;
}
