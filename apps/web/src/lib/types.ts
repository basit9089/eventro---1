/**
 * Frontend copies of the API response shapes the web app consumes.
 *
 * These mirror the interfaces exported by
 * `apps/api/src/events/events.service.ts`. They are duplicated here
 * rather than lifted into `@eventra/shared` because:
 *
 *   1. The API's types are defined alongside their service and
 *      depend on Prisma's generated enums; moving them wholesale
 *      into shared is a real refactor that deserves its own phase.
 *
 *   2. Only two shapes cross the wire today. A third of a package
 *      would be spent carrying types nothing consumes.
 *
 * If a shape here drifts from the API's, the drift shows up as a
 * runtime error on first render — which is exactly when we want to
 * know. A future phase lifts the shared ones into `@eventra/shared`.
 *
 * Dates are typed as `string` because JSON serialization turns Date
 * objects into ISO 8601 strings. The API uses Date internally; the
 * wire format is a string.
 */

export type UserRole = 'USER' | 'HOST' | 'ADMIN';

export interface EventCategorySummary {
  id: string;
  name: string;
  slug: string;
}

export interface EventHostSummary {
  id: string;
  role: UserRole;
}

/**
 * The shape returned by GET /events (the list endpoint).
 *
 * Deliberately slimmer than the single-event response: it omits
 * description, rules, viewer context, and internal timestamps.
 */
export interface EventSummary {
  id: string;
  code: string;
  title: string;
  coverImageUrl: string | null;
  tags: string[];
  /** ISO 8601 UTC instant. */
  startAt: string;
  /** ISO 8601 UTC instant. */
  endAt: string;
  /** IANA timezone identifier, e.g. "Africa/Lagos". */
  timezone: string;
  venueName: string | null;
  category: EventCategorySummary;
  host: EventHostSummary;
  /** Straight-line distance in metres when a nearby query was made, else null. */
  distanceMeters: number | null;
}

export interface EventListResponse {
  items: EventSummary[];
  nextCursor: string | null;
}
