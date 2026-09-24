import { randomInt } from 'node:crypto';

/**
 * Generate a fresh 5-digit event code.
 *
 * Codes are random rather than sequential for one reason: privacy.
 * A sequential counter would let anyone enumerate unlisted events by
 * walking 00001, 00002, ... - which defeats the purpose of an
 * unlisted event (§11). Random codes with 100,000 possible values
 * make brute-force scanning impractical at any realistic scale.
 *
 * The caller is responsible for retrying on collision. See
 * EventsService.createWithUniqueCode() for the retry loop.
 *
 * Uses `node:crypto.randomInt`, not `Math.random`. Math.random is
 * not a CSPRNG and its output is predictable from prior values -
 * unacceptable for a value that gates access to unlisted events.
 */
export function generateEventCode(): string {
  // randomInt(min, max) is exclusive of max, so 0..99999 inclusive.
  // padStart ensures "5" becomes "00005" and every code is exactly
  // 5 characters, matching the VarChar(5) column from Phase 11.
  return String(randomInt(0, 100_000)).padStart(5, '0');
}
