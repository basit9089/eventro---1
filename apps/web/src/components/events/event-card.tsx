import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { formatEventDate } from '@/lib/format';
import type { EventSummary } from '@/lib/types';

/**
 * A single event card. Presentational only.
 *
 * Marked `'use client'` because it is rendered from within the
 * Client `EventsSection` component (for "Load more"). Client
 * Components cannot import Server Components, so the whole card
 * tree must be client-compatible. It has no state of its own.
 */
export interface EventCardProps {
  event: EventSummary;
}

export function EventCard({ event }: EventCardProps) {
  const href = `/events/${event.code}`;

  return (
    <Card className="overflow-hidden transition-shadow hover:shadow-md">
      <Link href={href} className="block">
        {/* Cover image or fallback */}
        <div className="bg-muted grid aspect-[16/9] place-items-center">
          {event.coverImageUrl ? (
            <img
              src={event.coverImageUrl}
              alt=""
              className="h-full w-full object-cover"
              // Images in later phases move to next/image for
              // optimisation; a plain <img> is enough for now.
            />
          ) : (
            <span className="text-muted-foreground text-3xl font-semibold">
              {event.title.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 text-base font-semibold leading-snug">{event.title}</h3>
            <Badge variant="muted" className="shrink-0">
              {event.category.name}
            </Badge>
          </div>

          <p className="text-muted-foreground text-sm">
            {formatEventDate(event.startAt, event.timezone)}
          </p>

          <p className="text-muted-foreground line-clamp-1 text-sm">
            {event.venueName ?? 'Location to be announced'}
          </p>

          {event.distanceMeters !== null ? (
            <p className="text-muted-foreground text-xs">
              {formatDistance(event.distanceMeters)} away
            </p>
          ) : null}
        </div>
      </Link>
    </Card>
  );
}

/** Format a distance in metres as a short human-readable string. */
function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
