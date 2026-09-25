import Link from 'next/link';

import { Container } from './container';

/**
 * Site footer.
 *
 * Static per request: wordmark and a short tagline. Links to legal
 * pages, host tooling, and profiles arrive with their phases.
 */
export function Footer() {
  return (
    <footer className="border-border border-t py-10">
      <Container>
        <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="bg-primary text-primary-foreground grid h-8 w-8 place-items-center rounded-md text-sm font-bold">
              E
            </span>
            <span className="text-lg tracking-tight">Eventra</span>
          </Link>
          <p className="text-muted-foreground text-sm">Discover and book events near you.</p>
        </div>
      </Container>
    </footer>
  );
}
