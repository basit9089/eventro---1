import 'server-only';

import type { CategoryListResponse, EventListResponse, EventResponse } from './types';

/**
 * Server-only API client.
 *
 * The `server-only` import makes a Client Component that tries to
 * import this file fail at build time with a clear message, rather
 * than at runtime with a confusing "fetch is not defined" or, worse,
 * silently leaking API_URL into the browser bundle.
 *
 * All requests are server-to-server. The browser never sees the API
 * URL, and the API does not need CORS.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function getApiBaseUrl(): string {
  const url = process.env.API_URL;
  if (!url) {
    // Fail loudly. Without this, a missing env var produces a
    // "fetch failed" with no indication of which variable is
    // missing, which is a five-minute debugging session.
    throw new Error(
      'API_URL is not set. Copy apps/web/.env.example to apps/web/.env.local and set it.',
    );
  }
  return url.replace(/\/$/, ''); // Trim a trailing slash if present.
}

/**
 * Query parameters accepted by GET /events.
 *
 * A subset of the full API surface. As later phases add UI for
 * search, filters, and sort, they extend this and the route handler.
 */
export interface ListEventsParams {
  limit?: number;
  cursor?: string;
  q?: string;
  category?: string;
  tag?: string;
  sort?: 'date' | 'newest' | 'distance';
}

/**
 * Fetch a page of events.
 *
 * Returns `null` on network failure so callers can render an error
 * state rather than throwing. A non-2xx response from the API is
 * thrown as `ApiError`, which the page handles separately — the two
 * are meaningfully different (the API is reachable but unhappy vs.
 * the API is unreachable).
 *
 * `no-store` because every response is user-agnostic and could be
 * cached, but caching is a decision for a later phase with real
 * traffic to reason about. For now: always fresh.
 */
export async function listEvents(params: ListEventsParams): Promise<EventListResponse> {
  const base = getApiBaseUrl();

  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.q) search.set('q', params.q);
  if (params.category) search.set('category', params.category);
  if (params.tag) search.set('tag', params.tag);
  if (params.sort) search.set('sort', params.sort);

  const queryString = search.toString();
  const url = `${base}/events${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, { cache: 'no-store' });

  if (!response.ok) {
    throw new ApiError(`API returned ${response.status}`, response.status);
  }

  return (await response.json()) as EventListResponse;
}

/**
 * Fetch a single event by its 5-digit code.
 *
 * Returns `null` when the API responds with **404**, which the API
 * uses for both "no such event" and "you are not allowed to see
 * this event" (Phase 15's policy — the caller learns nothing either
 * way). The page turns this into a Next.js `notFound()`.
 *
 * Throws `ApiError` for any other non-2xx status, and throws the
 * native fetch error for network failures. The page distinguishes
 * "not found" from "the API is unreachable" — they are meaningfully
 * different states.
 *
 * `no-store` because viewer context is per-caller and will become
 * session-aware in Phase 32; caching it would be a subtle security
 * bug.
 */
export async function getEventByCode(code: string): Promise<EventResponse | null> {
  const base = getApiBaseUrl();
  const url = `${base}/events/by-code/${encodeURIComponent(code)}`;

  const response = await fetch(url, { cache: 'no-store' });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ApiError(`API returned ${response.status}`, response.status);
  }

  return (await response.json()) as EventResponse;
}

/**
 * Fetch the list of event categories.
 *
 * Public endpoint (Phase 19). The list is small (~6 rows) and
 * changes rarely, but `no-store` is kept for consistency with the
 * rest of the client — caching is a Phase 69 decision, not a
 * per-endpoint one.
 */
export async function listCategories(): Promise<CategoryListResponse> {
  const base = getApiBaseUrl();
  const response = await fetch(`${base}/categories`, { cache: 'no-store' });

  if (!response.ok) {
    throw new ApiError(`API returned ${response.status}`, response.status);
  }

  return (await response.json()) as CategoryListResponse;
}
