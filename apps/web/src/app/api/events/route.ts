import { NextResponse, type NextRequest } from 'next/server';

import { ApiError, listEvents, type ListEventsParams } from '@/lib/api';

/**
 * Browser-facing proxy for GET /events.
 *
 * Why this exists:
 *   - The browser talks to one origin (the Next.js app). No CORS is
 *     needed on the API for browser requests.
 *   - The API URL is not exposed to the client. The client sees
 *     `/api/events`, not `http://api-host:3001/events`.
 *   - When Phase 32 introduces auth cookies, they will be set on the
 *     frontend origin and forwarded server-side, which is the pattern
 *     most secure setups use.
 *
 * What it does NOT do:
 *   - Caching. Every request is `no-store` for now.
 *   - Rate limiting. That belongs on the API, not on the proxy.
 *   - Auth. The `/events` endpoint is public (Phase 15).
 *
 * Errors:
 *   - Network failure reaching the API  -> 502
 *   - API returned 4xx or 5xx           -> forwarded as-is, so a
 *     client sees the same status the API produced (400, 404, ...)
 */
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams;

  // Only pass through parameters the API accepts. Anything else is
  // dropped so an unknown query string cannot cause surprising
  // behaviour downstream. The DTO on the API would reject unknowns
  // with a 400 anyway, but filtering here gives a cleaner error path.
  const params: ListEventsParams = {};
  const limit = search.get('limit');
  if (limit) params.limit = Number(limit);
  const cursor = search.get('cursor');
  if (cursor) params.cursor = cursor;
  const q = search.get('q');
  if (q) params.q = q;
  const category = search.get('category');
  if (category) params.category = category;
  const tag = search.get('tag');
  if (tag) params.tag = tag;
  const sort = search.get('sort');
  if (sort === 'date' || sort === 'newest' || sort === 'distance') {
    params.sort = sort;
  }

  try {
    const data = await listEvents(params);
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof ApiError) {
      // The API responded but with a non-2xx status. Forward it.
      return NextResponse.json(
        { error: 'Upstream API error', status: error.status },
        { status: error.status },
      );
    }
    // Reaching the API failed entirely (DNS, connection refused, etc.).
    // 502 Bad Gateway is the correct status.
    return NextResponse.json({ error: 'Could not reach the upstream API' }, { status: 502 });
  }
}
