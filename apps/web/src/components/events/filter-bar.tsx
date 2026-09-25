'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { cn } from '@/lib/cn';
import type { EventCategorySummary } from '@/lib/types';

/**
 * The sort tabs shown in this phase. `distance` is deliberately
 * absent: it requires `lat` and `lng`, which the UI cannot supply
 * until Phase 31b adds the location button.
 *
 * Values are the same strings the API accepts (Phase 23). There is
 * no client-side mapping between display labels and API values —
 * the label is the value's friendly name, and the value is what
 * travels in the URL.
 */
const SORTS = [
  { value: 'date', label: 'Soonest' },
  { value: 'newest', label: 'Just published' },
] as const;

export interface FilterBarProps {
  /** Full category list from `GET /categories`, fetched server-side. */
  categories: EventCategorySummary[];
}

/**
 * The discovery filter bar.
 *
 * Reads filter state from the URL and writes changes back to it via
 * `router.push`. The URL is the single source of truth — there is no
 * local state that could drift from it.
 *
 * Renders identically on `/` and `/search`. The two pages fetch
 * different data but the filter controls are the same, so a change
 * in one place is a change for both. That is the whole reason this
 * component takes the URL, not the current filters, as its input.
 *
 * The wrapper provides the Suspense boundary that `useSearchParams`
 * requires (same pattern as `SearchBox` in Phase 30).
 */
export function FilterBar({ categories }: FilterBarProps) {
  return (
    <Suspense fallback={<FilterBarSkeleton />}>
      <FilterBarInner categories={categories} />
    </Suspense>
  );
}

function FilterBarInner({ categories }: FilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const activeSort = searchParams.get('sort') ?? 'date';
  const activeCategory = searchParams.get('category');

  // Which filters are currently applied? Used for the "Clear"
  // button's visibility. `q`, `tag`, `from`, and `to` are not
  // rendered in this phase but count if present — a user who
  // arrived via a shared link with `?tag=jazz` should still be able
  // to clear it.
  const hasActiveFilter =
    searchParams.has('category') ||
    searchParams.has('tag') ||
    searchParams.has('from') ||
    searchParams.has('to') ||
    searchParams.has('q') ||
    searchParams.has('lat') ||
    searchParams.has('lng') ||
    (searchParams.has('sort') && searchParams.get('sort') !== 'date');

  /**
   * Update URL parameters and navigate. Any change discards the
   * cursor — a cursor is valid for exactly one query (Phase 24),
   * and the server rejects a mismatched one with a 400.
   *
   * Every value is passed through `URLSearchParams`, which encodes
   * it. A category slug or sort value containing `&` or `=` would
   * be safely escaped.
   */
  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }

    // Any filter change invalidates the cursor. This is not
    // optional — the API enforces it.
    next.delete('cursor');

    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function setSort(sort: string) {
    // `date` is the API's default. Omitting it keeps URLs clean and
    // makes the default case indistinguishable from "no sort
    // specified", which is what it is.
    updateParams({ sort: sort === 'date' ? null : sort });
  }

  function setCategory(slug: string | null) {
    updateParams({ category: slug });
  }

  function clearAll() {
    // Preserve `q` on the search page — clearing filters should not
    // throw away the search term. Everywhere else, clear everything.
    const next = new URLSearchParams();
    const q = searchParams.get('q');
    if (q) next.set('q', q);

    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <div className="space-y-4">
      {/* Row 1: sort tabs, and clear-all on the right. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sort order"
          className="bg-muted inline-flex rounded-md p-0.5"
        >
          {SORTS.map((option) => {
            const selected = activeSort === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSort(option.value)}
                className={cn(
                  'rounded-sm px-3 py-1.5 text-sm font-medium transition-colors',
                  'focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-2',
                  selected
                    ? 'bg-surface text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {hasActiveFilter ? (
          <button
            type="button"
            onClick={clearAll}
            className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {/* Row 2: category chips. Horizontal scroll on narrow screens
          so the row never wraps to multiple lines. */}
      <div
        role="group"
        aria-label="Filter by category"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        <CategoryChip
          label="All"
          selected={activeCategory === null}
          onClick={() => setCategory(null)}
        />
        {categories.map((category) => (
          <CategoryChip
            key={category.slug}
            label={category.name}
            selected={activeCategory === category.slug}
            onClick={() => setCategory(category.slug)}
          />
        ))}
      </div>
    </div>
  );
}

function CategoryChip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1 text-sm font-medium transition-colors',
        'focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-2',
        selected
          ? 'bg-primary text-primary-foreground border-primary'
          : 'border-border text-muted-foreground hover:text-foreground hover:border-foreground/30',
      )}
    >
      {label}
    </button>
  );
}

function FilterBarSkeleton() {
  // Matches the real bar's height so page content does not shift
  // when the client component hydrates.
  return (
    <div className="space-y-4">
      <div className="bg-muted h-8 w-48 rounded-md" />
      <div className="flex gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-muted h-7 w-20 rounded-full" />
        ))}
      </div>
    </div>
  );
}
