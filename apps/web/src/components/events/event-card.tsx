import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { formatDistance, formatEventDateRange } from '@/lib/format';
import type { EventSummary } from '@/lib/types';

import { CoverImage } from './cover-image';

/**
 * A single event card. Presentational only; no state of its own.
 *
 * Rendered from inside the Client `EventsSection` component, so it
 * is implicitly client-side. It does not fetch anything.
 *
 * The whole card is one `<Link>`. This gives keyboard users a
 * single tab stop per card and means a tap anywhere on the card
 * opens the event — the standard, mobile-first interaction. When
 * Phase 31 makes tags clickable, this structure will need revisiting
 * (nested interactive elements inside a link); the phase that adds
 * it will handle that.
 */
export interface EventCardProps {
  event: EventSummary;
}

export function EventCard({ event }: EventCardProps) {
  const href = `/events/${event.code}`;

  return (
    <Card className="hover:border-primary/30 overflow-hidden transition-colors">
      <Link href={href} className="block focus-visible:outline-none">
        <CoverImage src={event.coverImageUrl} title={event.title} />

        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 text-base font-semibold leading-snug">{event.title}</h3>
            <Badge variant="muted" className="shrink-0">
              {event.category.name}
            </Badge>
          </div>

          <p className="text-muted-foreground text-sm">
            {formatEventDateRange(event.startAt, event.endAt, event.timezone)}
          </p>

          <p className="text-muted-foreground line-clamp-1 text-sm">
            {event.venueName ?? 'Location to be announced'}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {event.tags.slice(0, 2).map((tag) => (
              <Badge key={tag} variant="muted" className="text-xs">
                {tag}
              </Badge>
            ))}
            {event.tags.length > 2 ? (
              <span className="text-muted-foreground text-xs">+{event.tags.length - 2}</span>
            ) : null}

            {event.distanceMeters !== null ? (
              <span className="text-muted-foreground ml-auto text-xs">
                {formatDistance(event.distanceMeters)} away
              </span>
            ) : null}
          </div>
        </div>
      </Link>
    </Card>
  );
}
