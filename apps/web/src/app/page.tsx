import { EventsSection } from '@/components/events/events-section';
import { FilterBar } from '@/components/events/filter-bar';
import { Container } from '@/components/layout/container';
import { Stack } from '@/components/layout/stack';
import { listCategories, listEvents } from '@/lib/api';
import type { CategoryListResponse, EventListResponse } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Home page: the public discovery list.
 *
 * Server Component. Fetches the category list (for the filter bar)
 * and the first page of events in parallel. The Client FilterBar
 * and Client EventsSection handle all interactivity.
 *
 * `sort` is read from the URL and passed to the API, matching what
 * the FilterBar writes back.
 */
export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;

  const query = {
    q: firstString(params.q),
    category: firstString(params.category),
    tag: firstString(params.tag),
    sort: normaliseSort(firstString(params.sort)),
  };

  let categories: CategoryListResponse | null = null;
  let initial: EventListResponse | null = null;
  let errorMessage: string | null = null;

  const [categoriesResult, eventsResult] = await Promise.allSettled([
    listCategories(),
    listEvents({ limit: 12, ...query }),
  ]);

  if (categoriesResult.status === 'fulfilled') {
    categories = categoriesResult.value;
  } else {
    // A failed category fetch should not blank the page. The
    // FilterBar will render with an empty list (only "All").
    categories = { items: [] };
  }

  if (eventsResult.status === 'fulfilled') {
    initial = eventsResult.value;
  } else {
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

        <FilterBar categories={categories?.items ?? []} />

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

function firstString(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Constrain the sort to what this phase's UI supports. A URL with
 * `?sort=distance` (or any unknown value) is normalised to
 * `undefined` so the page renders the default rather than
 * propagating an unsupported filter to the API.
 *
 * `distance` will be allowed once Phase 31b adds the location
 * button that can supply `lat`/`lng`.
 */
function normaliseSort(value: string | undefined): 'date' | 'newest' | undefined {
  if (value === 'newest') return 'newest';
  return undefined;
}
