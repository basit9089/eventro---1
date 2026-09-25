import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';

import { Container } from './container';
import { MobileNav } from './mobile-nav';
import { AUTH_LINKS, HEADER_HEIGHT_CLASS, NAV_LINKS } from './nav-links';
import { SearchBox } from './search-box';

/**
 * Site header.
 *
 * Server Component: only renders links and passes two small client
 * components (SearchBox, MobileNav) for the pieces that need state.
 * The header itself is static per request.
 */
export function Header() {
  return (
    <header className="bg-background/95 supports-[backdrop-filter]:bg-background/70 border-border sticky top-0 z-40 border-b backdrop-blur">
      <Container>
        <div className={`flex ${HEADER_HEIGHT_CLASS} items-center gap-4`}>
          {/* Wordmark */}
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="bg-primary text-primary-foreground grid h-8 w-8 place-items-center rounded-md text-sm font-bold">
              E
            </span>
            <span className="text-lg tracking-tight">Eventra</span>
          </Link>

          {/* Search box — desktop only */}
          <div className="hidden flex-1 justify-center md:flex">
            <SearchBox className="max-w-lg" />
          </div>

          {/* Primary nav */}
          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-muted-foreground hover:text-foreground text-sm font-medium transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Desktop auth actions */}
          <div className="hidden items-center gap-2 md:flex">
            {AUTH_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={buttonClasses(link.variant, 'sm')}>
                {link.label}
              </Link>
            ))}
          </div>

          {/* Mobile: search is in the drawer, only the hamburger shows */}
          <div className="ml-auto md:hidden">
            <MobileNav />
          </div>
        </div>
      </Container>
    </header>
  );
}
