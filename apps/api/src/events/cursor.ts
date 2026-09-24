import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import type { SortKey } from './dto/list-events-query.dto';

/**
 * The inputs that determine which result set a cursor belongs to.
 *
 * Excludes `limit` (page size can legitimately change mid-scroll)
 * and `cursor` itself. Includes every filter that changes the set
 * of rows: search term, category, tag, date range, and the nearby
 * reference point.
 *
 * Values are the *resolved* ones (categoryId after slug lookup,
 * lowercased tag, Dates after parsing). Two requests with the same
 * effective filters — including one with `?category=Parties` and
 * one with `?category=parties` — produce the same fingerprint,
 * because resolution happens before this is called.
 */
export interface FingerprintInput {
  q: string;
  categoryId?: string;
  tag?: string;
  from?: Date;
  to?: Date;
  near?: { lat: number; lng: number; radiusMeters: number };
}

export interface EncodedCursorInput {
  sort: SortKey;
  value: string | number;
  id: string;
  fingerprint: string;
}

export interface DecodedCursor {
  /**
   * Position value within the active sort. A Date for date/newest,
   * a number (metres) for distance.
   */
  value: Date | number;
  /** Row id used for tie-breaking at the cursor position. */
  id: string;
}

/**
 * Compute a short, deterministic fingerprint of a filter set.
 *
 * Two calls with equivalent filters produce the same fingerprint;
 * any difference in q, category, tag, dates, or the nearby reference
 * point produces a different one.
 *
 * 48 bits (12 hex chars) is the output size. With every request
 * comparing one fingerprint, the birthday-bound collision risk is
 * negligible at any realistic request volume. Widening to 16 chars
 * later is a one-line change.
 *
 * The JSON shape uses short keys because the fingerprint ends up in
 * a URL. Dates are ISO strings (stable across environments);
 * numbers stay numbers (so `6.4281` and `6.42810` fingerprint the
 * same value).
 */
export function computeFingerprint(input: FingerprintInput): string {
  const normalized = JSON.stringify({
    q: input.q,
    c: input.categoryId ?? null,
    t: input.tag ?? null,
    f: input.from?.toISOString() ?? null,
    o: input.to?.toISOString() ?? null,
    n: input.near
      ? { lat: input.near.lat, lng: input.near.lng, r: input.near.radiusMeters }
      : null,
  });
  return createHash('sha256').update(normalized).digest('hex').slice(0, 12);
}

/**
 * Encode a cursor.
 *
 * Format v3: base64url("<sort>|<value>|<id>|<fingerprint>").
 *
 * The cursor is opaque to clients. Its internal shape is a
 * server-side detail and may change between phases; clients must
 * treat it as a value they received from a previous response and
 * pass back verbatim.
 */
export function encodeCursor(input: EncodedCursorInput): string {
  return Buffer.from(
    `${input.sort}|${input.value}|${input.id}|${input.fingerprint}`,
    'utf8',
  ).toString('base64url');
}

/**
 * Decode a cursor and verify it belongs to the current request.
 *
 * Three failure modes, three messages:
 *   - Malformed (not 4 parts, empty id, unparseable value)
 *       -> "Invalid cursor."
 *   - Valid v3, different sort
 *       -> "Cursor does not match the active sort."
 *   - Valid v3, same sort, different filters
 *       -> "Cursor does not match the active filters."
 *
 * The three messages are deliberately distinct. A client that gets
 * "does not match the active filters" knows it forgot to clear the
 * cursor on a filter change. A client that gets "does not match the
 * active sort" knows the sort changed. A client that gets "Invalid
 * cursor." knows the value is malformed or from an older API
 * version. None of the messages reveals state the client did not
 * already send.
 */
export function decodeCursor(
  raw: string,
  expectedSort: SortKey,
  expectedFingerprint: string,
): DecodedCursor {
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  const parts = decoded.split('|');

  if (parts.length !== 4) {
    throw new BadRequestException('Invalid cursor.');
  }

  const [cursorSort, rawValue, id, fingerprint] = parts as [
    string,
    string,
    string,
    string,
  ];

  if (cursorSort !== expectedSort) {
    throw new BadRequestException('Cursor does not match the active sort.');
  }
  if (fingerprint !== expectedFingerprint) {
    throw new BadRequestException('Cursor does not match the active filters.');
  }
  if (id.length === 0) {
    throw new BadRequestException('Invalid cursor.');
  }

  if (cursorSort === 'distance') {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) {
      throw new BadRequestException('Invalid cursor.');
    }
    return { value, id };
  }

  const value = new Date(rawValue);
  if (Number.isNaN(value.getTime())) {
    throw new BadRequestException('Invalid cursor.');
  }
  return { value, id };
}
