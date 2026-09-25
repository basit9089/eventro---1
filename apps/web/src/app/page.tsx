import { EventsSection } from '@/components/events/events-section';
import { Container } from '@/components/layout/container';
import { Stack } from '@/components/layout/stack';
import { listEvents } from '@/lib/api';
import type { EventListResponse } from '@/lib/types';

/**
 * Home page: the public discovery list.
 *
 * Server Component. Reads the URL query string, fetches the first
 * page from the API server-to-server, and hands the data to the
 * Client EventsSection which renders it and handles pagination.
 *
 * `revalidate: 0` / `no-store` is set inside `listEvents` so a fresh
 * load always shows current data. Caching is a later decision.
 */
export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const query = {
    q: firstString(params.q),
    category: firstString(params.category),
    tag: firstString(params.tag),
  };

  let initial: EventListResponse | null = null;
  let errorMessage: string | null = null;

  try {
    initial = await listEvents({ limit: 12, ...query });
  } catch {
    // The API is unreachable or returned an error. Render a friendly
    // message instead of the Next.js error boundary — a broken
    // upstream should not look like a broken frontend.
    errorMessage = 'Could not load events right now. Please try again shortly.';
  }

  return (
    <Container className="py-10 sm:py-14">
      <Stack gap="lg">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Discover events</h1>
          <p className="text-muted-foreground mt-2">
            Parties, seminars, concerts, meetups and more.
          </p>
        </header>

        {errorMessage ? (
          <div role="alert" className="border-danger/40 bg-danger/5 rounded-lg border p-6">
            <p className="text-danger font-medium">{errorMessage}</p>
          </div>
        ) : initial ? (
          <EventsSection
            initialItems={initial.items}
            initialCursor={initial.nextCursor}
            query={query}
          />
        ) : null}
      </Stack>
    </Container>
  );
}

/**
 * Next.js parses a repeated query parameter (`?q=a&q=b`) as an
 * array. The discovery API takes a single value per parameter, so
 * we take the first and ignore the rest.
 */
function firstString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
