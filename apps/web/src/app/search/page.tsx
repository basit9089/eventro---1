import type { Metadata } from 'next';

import { EventsSection } from '@/components/events/events-section';
import { FilterBar } from '@/components/events/filter-bar';
import { Container } from '@/components/layout/container';
import { Stack } from '@/components/layout/stack';
import { listCategories, listEvents } from '@/lib/api';
import type { CategoryListResponse, EventListResponse } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const params = await searchParams;
  const q = firstString(params.q);
  return {
    title: q ? `Search: ${q}` : 'Search',
  };
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;

  const q = firstString(params.q);
  const category = firstString(params.category);
  const tag = firstString(params.tag);
  const sort = normaliseSort(firstString(params.sort));

  const query = { q, category, tag, sort };

  // Fetch categories in parallel with the (conditionally needed)
  // event list. The FilterBar is always rendered so categories are
  // always worth loading.
  const categoriesPromise = listCategories().catch((): CategoryListResponse => ({ items: [] }));

  // No term typed. Show a prompt and skip the events API call.
  if (!q || q.trim().length === 0) {
    const categories = await categoriesPromise;
    return (
      <Container className="py-10 sm:py-14">
        <Stack gap="lg">
          <header>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Search</h1>
            <p className="text-muted-foreground mt-2">
              Type a term in the search box above to find events.
            </p>
          </header>

          <FilterBar categories={categories.items} />
        </Stack>
      </Container>
    );
  }

  let initial: EventListResponse | null = null;
  let errorMessage: string | null = null;

  try {
    initial = await listEvents({ limit: 12, ...query });
  } catch {
    errorMessage = 'Could not search right now. Please try again shortly.';
  }

  const categories = await categoriesPromise;

  return (
    <Container className="py-10 sm:py-14">
      <Stack gap="lg">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Results for “{q}”</h1>
        </header>

        <FilterBar categories={categories.items} />

        {errorMessage ? (
          <div role="alert" className="border-danger/40 bg-danger/5 rounded-lg border p-6">
            <p className="text-danger font-medium">{errorMessage}</p>
          </div>
        ) : initial ? (
          <EventsSection
            initialItems={initial.items}
            initialCursor={initial.nextCursor}
            query={query}
            emptyState={
              <div className="border-border rounded-lg border border-dashed py-16 text-center">
                <p className="text-foreground font-medium">No events match “{q}”</p>
                <p className="text-muted-foreground mt-1 text-sm">
                  Try different keywords, or browse the discovery page.
                </p>
              </div>
            }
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

function normaliseSort(value: string | undefined): 'date' | 'newest' | undefined {
  if (value === 'newest') return 'newest';
  return undefined;
}
