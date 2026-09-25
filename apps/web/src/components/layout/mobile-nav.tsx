'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { buttonClasses } from '@/components/ui/button';
import { cn } from '@/lib/cn';

import { AUTH_LINKS, NAV_LINKS } from './nav-links';
import { SearchBox } from './search-box';

/**
 * Mobile hamburger + drawer.
 *
 * The only client component in the shell besides SearchBox. The
 * header itself is a Server Component; the client boundary is
 * scoped to what actually needs state (open/closed here).
 */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close on navigation.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lock body scroll while the drawer is visible.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'grid h-10 w-10 place-items-center rounded-md',
          'text-foreground hover:bg-muted transition-colors',
          'focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-2',
        )}
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          {open ? (
            <>
              <path d="M5 5l10 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M4 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M4 13h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </>
          )}
        </svg>
      </button>

      {open ? (
        <div id="mobile-nav-drawer" className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-black/40"
          />

          <nav
            aria-label="Mobile"
            className="bg-surface border-border absolute inset-x-0 top-16 border-b p-6 shadow-lg"
          >
            {/* Search is the first thing in the drawer — it is the
                primary action on mobile. */}
            <SearchBox placeholder="Search events…" />

            <ul className="mt-4 flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="hover:bg-muted block rounded-md px-3 py-2 text-base font-medium"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="border-border mt-4 border-t pt-4">
              <div className="flex flex-col gap-2">
                {AUTH_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(buttonClasses(link.variant), 'w-full')}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          </nav>
        </div>
      ) : null}
    </>
  );
}
