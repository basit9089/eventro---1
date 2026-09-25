'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, type FormEvent } from 'react';

import { cn } from '@/lib/cn';

export interface SearchBoxProps {
  /** Extra classes for the outer form. */
  className?: string;
  /** Passed to the input's placeholder. */
  placeholder?: string;
}

/**
 * Header search box.
 *
 * Behaviour:
 *   - Reads `?q=` from the current URL to prefill the input.
 *   - Submits by navigating to `/search?q=<term>` via router.push
 *     (client-side navigation, no full page reload).
 *   - Falls back to a native GET form if JavaScript is disabled —
 *     the `action` and `method` props on the form make the same
 *     request the JS path makes.
 *
 * Why uncontrolled with a `key`:
 *   A controlled input would need to sync its state to the URL on
 *   every navigation, and that sync is the source of well-known
 *   bugs (input lags behind the URL, loses focus on rapid changes,
 *   disagrees with the browser's back button). An uncontrolled
 *   input with `defaultValue` and a `key` that changes when the
 *   URL's `q` changes is simpler and always correct: React remounts
 *   the input on a real change, and leaves it alone otherwise.
 *
 * The inner component exists because `useSearchParams` requires a
 * Suspense boundary in the App Router — it opts the tree into
 * dynamic rendering, and Next.js insists the boundary be explicit.
 * The wrapper provides it so callers do not have to remember.
 */
export function SearchBox({ className, placeholder = 'Search events…' }: SearchBoxProps) {
  return (
    <Suspense fallback={<SearchBoxSkeleton className={className} />}>
      <SearchBoxInner className={className} placeholder={placeholder} />
    </Suspense>
  );
}

function SearchBoxInner({ className, placeholder }: SearchBoxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get('q') ?? '';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Read the raw input value from the form. This is what the user
    // just typed, not what was in the URL, which is the whole point.
    const formData = new FormData(event.currentTarget);
    const raw = formData.get('q');
    const term = typeof raw === 'string' ? raw.trim() : '';

    if (term.length === 0) {
      router.push('/search');
      return;
    }
    router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  return (
    <form
      action="/search"
      method="get"
      onSubmit={handleSubmit}
      role="search"
      className={cn('relative w-full', className)}
    >
      <span
        className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
        aria-hidden="true"
      >
        <MagnifierIcon />
      </span>
      <input
        // `key` forces a remount when the URL's `q` changes, so
        // `defaultValue` reapplies. Navigating between /search?q=a
        // and /search?q=b updates the input; typing into the input
        // and then a client-side navigation that leaves `q` the same
        // does not touch it.
        key={query}
        type="search"
        name="q"
        defaultValue={query}
        placeholder={placeholder}
        autoComplete="off"
        className={cn(
          'bg-surface text-surface-foreground placeholder:text-muted-foreground',
          'h-9 w-full rounded-md border border-border pl-9 pr-3 text-sm',
          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary',
        )}
      />
    </form>
  );
}

function SearchBoxSkeleton({ className }: { className?: string }) {
  // Same height as the real input so the header layout does not
  // shift when the client component hydrates.
  return <div className={cn('bg-muted h-9 w-full rounded-md', className)} />;
}

function MagnifierIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
