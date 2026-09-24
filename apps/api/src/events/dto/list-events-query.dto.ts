import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Upper bound on `limit`.
 *
 * 50 is a deliberate choice: large enough to cover a "load the first
 * screenful" request from any realistic client, small enough that a
 * malicious or buggy client cannot ask for the whole table in one go.
 * The cap is a safety net, not a product decision - a mobile UI will
 * use 10-20, a desktop grid 20-30.
 */
export const MAX_LIST_LIMIT = 50;

/**
 * Query parameters for GET /events.
 *
 * `limit` uses @Type(() => Number) because query parameters arrive as
 * strings ("20" not 20). Without the transform, @IsInt() would reject
 * every valid request.
 */
export class ListEventsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIST_LIMIT)
  limit?: number;

  /**
   * Opaque pagination token returned by a previous call as
   * `nextCursor`. Its format is an implementation detail and must not
   * be constructed by clients.
   *
   * Bounded to 500 chars so a malicious client cannot send a
   * megabyte-long string to be base64-decoded. A real cursor is
   * ~80 chars.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cursor?: string;
}
