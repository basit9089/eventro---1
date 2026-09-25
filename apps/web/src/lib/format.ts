/**
 * Formatting helpers.
 *
 * All formatting is deterministic given the same inputs, so a
 * Server Component and a Client Component render identical output
 * and React can hydrate without warnings.
 */

/**
 * Format an event's start time for display, using the event's own
 * timezone (stored on the event in Phase 11).
 *
 * Why a fixed locale ('en-GB'): the "correct" locale is the user's,
 * but the user's locale is a feature that needs user settings. Until
 * then, a single locale is applied uniformly, which is predictable
 * and produces clean output ("Sat, 15 Nov · 19:00").
 *
 * Why the event's timezone and not the browser's: the event happens
 * where it happens. A user in Lagos looking at a Berlin conference
 * should see Berlin time, because that is the time they need to show
 * up.
 */
export function formatEventDate(startAt: string, timezone: string): string {
  const date = new Date(startAt);

  const dayPart = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(date);

  return `${dayPart} · ${timePart}`;
}
