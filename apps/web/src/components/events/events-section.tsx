'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import type { EventListResponse, EventSummary } from '@/lib/types';

import { EventCard } from './event-card';

export interface EventsSectionProps {
  /** The first page, fetched on the server and passed down. */
  initialItems: EventSummary[];
  /** Cursor for the next page, or null if the first page was the last. */
  initialCursor: string | null;
  /**
   * Query parameters that were used to fetch the initial page.
   * Forwarded verbatim when loading more, so pagination stays
   * within the same filter set (Phase 24's cursor contract).
   */
  query: Record<string, string | undefined>;
  /**
   * Rendered instead of the default "no events yet" message when
   * the list is empty. Used by the search page to say "no results
   * for 'jazz'" rather than "check back soon".
   */
  emptyState?: ReactNode;
}

/**
 * The event list with client-side pagination.
 *
 * The initial page is rendered as part of the server-rendered HTML
 * (Client Components SSR by default in the App Router), so the first
 * paint already has content. Subsequent pages are fetched by the
 * client from the Next.js route handler at `/api/events`, which
 * proxies to the backend.
 *
 * Why a single Client Component holds all the list state, rather
 * than mixing Server-rendered and Client-rendered cards: keeping one
 * source of truth for `items` and `nextCursor` avoids the subtle
 * bugs that come from two renderers disagreeing about sequence.
 */
export function EventsSection({
  initialItems,
  initialCursor,
  query,
  emptyState,
}: EventsSectionProps) {
  const [items, setItems] = useState<EventSummary[]>(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
      }
      params.set('cursor', cursor);

      const response = await fetch(`/api/events?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const data = (await response.json()) as EventListResponse;
      setItems((previous) => [...previous, ...data.items]);
      setCursor(data.nextCursor);
    } catch {
      // The user's list is not lost — only the new page failed.
      // They can press the button again to retry.
      setError('Could not load more events. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (items.length === 0) {
    return <>{emptyState ?? <DefaultEmptyState />}</>;
  }

  return (
    <div className="space-y-8">
      <ul role="list" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((event) => (
          <li key={event.id}>
            <EventCard event={event} />
          </li>
        ))}
      </ul>

      <div className="flex flex-col items-center gap-3">
        {error ? (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        ) : null}

        {cursor ? (
          <Button variant="secondary" onClick={loadMore} loading={loading}>
            {loading ? 'Loading…' : 'Load more'}
          </Button>
        ) : (
          <p className="text-muted-foreground text-sm">You have reached the end.</p>
        )}
      </div>
    </div>
  );
}

function DefaultEmptyState() {
  return (
    <div className="border-border rounded-lg border border-dashed py-16 text-center">
      <p className="text-foreground font-medium">No events to show yet</p>
      <p className="text-muted-foreground mt-1 text-sm">
        Check back soon — events will appear here as hosts publish them.
      </p>
    </div>
  );
}
