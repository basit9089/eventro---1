/**
 * Formatting helpers.
 *
 * All formatting is deterministic given the same inputs, so a
 * Server Component and a Client Component render identical output
 * and React can hydrate without warnings. This is why nothing here
 * uses the browser's locale, the browser's timezone, or "now".
 */

const DAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
};

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
};

/**
 * A single calendar day in the given timezone, as a stable string.
 * Used to decide whether an event starts and ends on the same day
 * *from the perspective of its own location*.
 *
 * The timezone matters: an event in Lagos running 23:00 to 01:00
 * spans two days in Lagos, but only one day in UTC. The card should
 * say "Fri, 15 Nov – Sat, 16 Nov" because that is what a Lagos
 * attendee experiences.
 */
function calendarDayKey(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: timezone,
  }).format(date);
}

/**
 * Format an event's start time for display in its own timezone.
 *
 * A single-day event shows "Sat, 15 Nov · 19:00". A multi-day event
 * shows "Fri, 15 Nov – Sun, 17 Nov" — the start time of a multi-day
 * event is rarely what matters; its span is.
 *
 * Why the event's own timezone and not the browser's: the event
 * happens where it happens. A user in Lagos looking at a Berlin
 * conference should see Berlin time, because that is the time they
 * need to show up.
 */
export function formatEventDateRange(startAt: string, endAt: string, timezone: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);

  if (calendarDayKey(start, timezone) === calendarDayKey(end, timezone)) {
    const dayPart = new Intl.DateTimeFormat('en-GB', {
      ...DAY_FORMAT,
      timeZone: timezone,
    }).format(start);
    const timePart = new Intl.DateTimeFormat('en-GB', {
      ...TIME_FORMAT,
      timeZone: timezone,
    }).format(start);
    return `${dayPart} · ${timePart}`;
  }

  const dayFormatter = new Intl.DateTimeFormat('en-GB', {
    ...DAY_FORMAT,
    timeZone: timezone,
  });
  return `${dayFormatter.format(start)} – ${dayFormatter.format(end)}`;
}

/**
 * Format a distance in metres as a short human-readable string.
 *
 * Under 1 km: whole metres ("450 m"). At or above: one decimal
 * kilometre ("1.2 km"). The precision is chosen so the string is
 * readable on a card, not so it is accurate to the metre — the exact
 * value is available in the API response for anything that needs it.
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Format a single instant as a full date and time in the given
 * timezone. Used where the date, the time, and the year all matter
 * — currently the event detail page's "When" card.
 *
 * Example output: "Sat, 15 Nov 2026 · 19:00".
 *
 * Deterministic: fixed locale, explicit timezone. Safe to run on
 * both server and client without producing different strings.
 */
export function formatEventDateTime(dateString: string, timezone: string): string {
  const date = new Date(dateString);

  const dayPart = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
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
