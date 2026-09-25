import { cache } from 'react';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CoverImage } from '@/components/events/cover-image';
import { Container } from '@/components/layout/container';
import { Stack } from '@/components/layout/stack';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { getEventByCode } from '@/lib/api';
import { formatEventDateRange, formatEventDateTime } from '@/lib/format';

/**
 * Per-request memoization of the event fetch.
 *
 * `React.cache` deduplicates calls within a single render, so
 * generateMetadata and the page function share one API request even
 * though both call `getEvent()`. This is the idiomatic Next.js 15
 * pattern; without it, the fetch happens twice.
 */
const getEvent = cache(getEventByCode);

interface EventDetailPageProps {
  params: Promise<{ code: string }>;
}

/**
 * Page metadata (browser tab title, social preview). Runs before
 * the page renders, after the same fetch — one network request
 * thanks to the cache above.
 *
 * On a not-found event, the metadata is minimal. The page itself
 * calls `notFound()` and Next.js renders `app/not-found.tsx`.
 */
export async function generateMetadata({ params }: EventDetailPageProps): Promise<Metadata> {
  const { code } = await params;

  try {
    const event = await getEvent(code);
    if (!event) return { title: 'Event not found' };

    return {
      title: event.title,
      description: truncate(event.description, 160),
      openGraph: {
        title: event.title,
        description: truncate(event.description, 160),
        images: event.coverImageUrl ? [event.coverImageUrl] : undefined,
      },
    };
  } catch {
    // The API is unreachable. The page will render an error state;
    // metadata should not be the thing that fails first.
    return { title: 'Event' };
  }
}

export default async function EventDetailPage({ params }: EventDetailPageProps) {
  const { code } = await params;

  let event: Awaited<ReturnType<typeof getEvent>> = null;
  let loadError = false;

  try {
    event = await getEvent(code);
  } catch {
    loadError = true;
  }

  if (loadError) return <ErrorState />;
  if (!event) notFound();

  return (
    <Container className="max-w-4xl py-8 sm:py-12">
      <Stack gap="lg">
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          ← Discover
        </Link>

        <Card className="overflow-hidden">
          <CoverImage src={event.coverImageUrl} title={event.title} />
        </Card>

        <Stack gap="md">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{event.title}</h1>
            <Badge variant="muted">{event.category.name}</Badge>
          </div>

          {/* A cancelled event still renders — the API allows it so
              a bookmarked link shows the cancellation, not a 404
              (Phase 15's rule). A draft is only reachable by its
              owner or an admin, which currently requires a session
              the frontend does not send — so the DRAFT badge is
              present for correctness and becomes visible in
              Phase 32. */}
          {event.status === 'CANCELLED' ? (
            <div>
              <Badge variant="danger">Cancelled</Badge>
            </div>
          ) : null}
          {event.status === 'DRAFT' ? (
            <div>
              <Badge variant="muted">Draft</Badge>
            </div>
          ) : null}

          <p className="text-muted-foreground">
            {formatEventDateRange(event.startAt, event.endAt, event.timezone)}
            {' · '}
            {event.venueName ?? 'Location to be announced'}
          </p>
        </Stack>

        <p className="whitespace-pre-line text-base leading-7">{event.description}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="p-6">
            <h2 className="text-muted-foreground text-xs font-medium uppercase tracking-widest">
              When
            </h2>
            <div className="mt-3 space-y-3 text-sm">
              <div>
                <p className="text-muted-foreground text-xs">Starts</p>
                <p>{formatEventDateTime(event.startAt, event.timezone)}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Ends</p>
                <p>{formatEventDateTime(event.endAt, event.timezone)}</p>
              </div>
              <p className="text-muted-foreground pt-1 text-xs">Times shown in {event.timezone}</p>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-muted-foreground text-xs font-medium uppercase tracking-widest">
              Where
            </h2>
            <div className="mt-3 space-y-2 text-sm">
              <p>{event.venueName ?? 'Location to be announced'}</p>
              {event.address ? (
                <p className="text-muted-foreground whitespace-pre-line">{event.address}</p>
              ) : null}
            </div>
          </Card>
        </div>

        {event.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {event.tags.map((tag) => (
              <Badge key={tag} variant="muted">
                {tag}
              </Badge>
            ))}
          </div>
        ) : null}

        {event.minimumAge !== null || event.rules ? (
          <Card className="p-6">
            <h2 className="text-muted-foreground text-xs font-medium uppercase tracking-widest">
              Good to know
            </h2>
            <div className="mt-3 space-y-3 text-sm">
              {event.minimumAge !== null ? (
                <p>
                  Minimum age: {event.minimumAge}
                  {event.minimumAge === 0 ? ' (no restriction)' : '+'}
                </p>
              ) : null}
              {event.rules ? <p className="whitespace-pre-line">{event.rules}</p> : null}
            </div>
          </Card>
        ) : null}

        {/*
          -----------------------------------------------------------------
          Owner and admin management actions.

          The slot exists here but renders nothing in Phase 29, because
          `event.viewer.canManage` is always false: the frontend's
          server-to-server fetch does not carry an Authorization header.
          The API's read routes are `@OptionalAuth()` (Phase 15), so
          every request is treated as anonymous and the owner/admin
          flags come back false.

          Phase 32 (Auth UI) forwards the session cookie to this fetch,
          after which this section becomes live: Edit, Publish (for
          drafts), Delete, Attendees, Sales — each linking to the page
          that owns it.

          Building those buttons now would be building UI that cannot
          be reached, seen, or tested.
          -----------------------------------------------------------------
        */}
      </Stack>
    </Container>
  );
}

function ErrorState() {
  return (
    <Container className="max-w-4xl py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Could not load this event</h1>
      <p className="text-muted-foreground mt-2">
        The server is not responding. Please try again shortly.
      </p>
      <Link href="/" className="text-primary mt-6 inline-block text-sm font-medium">
        Back to discovery
      </Link>
    </Container>
  );
}

/** Truncate to a maximum length for use in metadata. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}
