import Link from 'next/link';

import { Container } from '@/components/layout/container';
import { buttonClasses } from '@/components/ui/button';

/**
 * Global 404 page.
 *
 * Rendered whenever a Server Component calls `notFound()`. The
 * current single call site is the event detail page, which calls it
 * for both a missing event and an event the caller cannot see — the
 * API returns the same 404 for both, so the page cannot distinguish
 * them and should not try.
 *
 * The wording is deliberately careful: "doesn't exist, or you don't
 * have access to it" is honest about the ambiguity without resolving
 * it. Saying "not found" alone would be a lie for a private event;
 * saying "you don't have access" would leak that the event exists.
 */
export default function NotFound() {
  return (
    <Container className="max-w-2xl py-24 text-center">
      <p className="text-muted-foreground text-sm font-medium uppercase tracking-widest">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Not found</h1>
      <p className="text-muted-foreground mt-3">
        This page doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <div className="mt-8">
        <Link href="/" className={buttonClasses('primary')}>
          Back to discovery
        </Link>
      </div>
    </Container>
  );
}
