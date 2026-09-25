/**
 * Navigation config for the site shell.
 *
 * One file, one source of truth for "what the nav is". The desktop
 * header and the mobile drawer render the same arrays, so a change
 * here changes both at once — there is no second list to forget on
 * the next refactor.
 */

export interface NavLink {
  href: string;
  label: string;
}

export interface AuthLink {
  href: string;
  label: string;
  /** The button look the header renders this link with. */
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
}

/**
 * Height of the site header. Used by the header layout and as the
 * drop offset for the mobile drawer.
 */
export const HEADER_HEIGHT_CLASS = 'h-16';

/**
 * Primary navigation links.
 *
 * Just discovery for now. Session/host links (Create, My events)
 * arrive with their phases and join this list.
 */
export const NAV_LINKS: NavLink[] = [{ href: '/', label: 'Discover' }];

/**
 * Auth actions shown in the header (desktop) and drawer (mobile).
 * The destination routes land in Phase 32 (Auth UI); until then they
 * resolve to the 404 page.
 */
export const AUTH_LINKS: AuthLink[] = [
  { href: '/signup', label: 'Sign up', variant: 'primary' },
  { href: '/login', label: 'Sign in', variant: 'ghost' },
];
