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

/**
 * Response shape from `GET /categories` (Phase 19).
 * Categories are a closed, server-curated list; the client only
 * renders what it is given.
 */
export interface CategoryListResponse {
  items: EventCategorySummary[];
}

/**
 * Who can see a published event. Mirrors the API's `EventVisibility`
 * enum. See §11 and Phase 15 for the rules.
 */
export type EventVisibility = 'PUBLIC' | 'PRIVATE' | 'UNLISTED';

/**
 * Lifecycle state of an event. Mirrors the API's `EventStatus` enum.
 * `COMPLETED` is deliberately absent — it is derived from `endAt`
 * and `now()`, never stored. See Phase 11.
 */
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED';

/**
 * What the authenticated caller can do with this event. Populated by
 * the API (Phase 16) from the access token. All `false` for anonymous
 * callers.
 */
export interface EventViewerContext {
  isOwner: boolean;
  isAdmin: boolean;
  canManage: boolean;
}

/**
 * The shape returned by `GET /events/:id` and
 * `GET /events/by-code/:code` (the detail endpoints).
 *
 * Larger than `EventSummary` (the list shape from Phase 17): it adds
 * description, rules, minimumAge, visibility, status, timestamps, and
 * viewer context.
 */
export interface EventResponse {
  id: string;
  code: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  tags: string[];
  /** ISO 8601 UTC instant. */
  startAt: string;
  /** ISO 8601 UTC instant. */
  endAt: string;
  /** IANA timezone identifier, e.g. "Africa/Lagos". */
  timezone: string;
  venueName: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  visibility: EventVisibility;
  status: EventStatus;
  minimumAge: number | null;
  rules: string | null;
  host: EventHostSummary;
  category: EventCategorySummary;
  /** ISO 8601 UTC instant, or null while the event is a draft. */
  publishedAt: string | null;
  /** ISO 8601 UTC instant. */
  createdAt: string;
  /** ISO 8601 UTC instant. */
  updatedAt: string;
  viewer: EventViewerContext;
}
