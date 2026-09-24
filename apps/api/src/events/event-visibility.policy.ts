import {
  EventStatus,
  EventVisibility,
  UserRole,
  type Prisma,
} from '@prisma/client';

import type { AuthenticatedUser } from '../auth/types';

/**
 * The subset of an Event the visibility policy needs.
 *
 * Deliberately narrow: a policy that takes the whole Event row would
 * be tempting to expand with "just one more check" until the rule is
 * unreadable. Three fields, one function.
 */
export interface ViewableEvent {
  hostId: string;
  status: EventStatus;
  visibility: EventVisibility;
}

/**
 * Can the given viewer see this event?
 *
 * This is the single source of truth for read access. Both
 * GET /events/:id (this phase) and the discovery endpoints that
 * arrive in later phases call this function or its companion
 * DISCOVERY_VISIBILITY_FILTER.
 *
 * The rules, in evaluation order:
 *
 *   1. Owner and admin always see the event.
 *      A host must be able to preview their own DRAFT via a direct
 *      link. An admin must be able to moderate any event. Checked
 *      first so nothing below can accidentally hide an event from
 *      the people responsible for it.
 *
 *   2. A DRAFT is never visible to anyone else.
 *      Publishing is a deliberate action (Phase 14). Until it
 *      happens, only the people in rule 1 can see the event.
 *
 *   3. A PRIVATE event is visible only to the people in rule 1.
 *      §11 says private events are "restricted to explicitly-invited
 *      users" - but the invitation system does not exist yet. Until
 *      it does, this line is where the invite check will go. Flagged
 *      as a dependency, not silently assumed away.
 *
 *   4. Everything else is visible to anyone with the link.
 *      PUBLISHED events with PUBLIC or UNLISTED visibility, and
 *      CANCELLED events, all fall through to `return true` here.
 *
 * Why cancelled events are still visible:
 *   A user who bookmarked a public event before it was cancelled
 *   should see "this event has been cancelled" rather than a bare
 *   404. Hiding a cancellation from people who were going to attend
 *   is user-hostile and creates support load.
 */
export function canViewEvent(
  event: ViewableEvent,
  viewer: AuthenticatedUser | undefined,
): boolean {
  // Rule 1: owner and admin.
  if (viewer) {
    if (event.hostId === viewer.id) return true;
    if (viewer.role === UserRole.ADMIN) return true;
  }

  // Rule 2: drafts are private to the owner.
  if (event.status === EventStatus.DRAFT) return false;

  // Rule 3: private events require an invitation, which is a
  // deferred dependency. Until it exists, only owner/admin (handled
  // above) can see them.
  if (event.visibility === EventVisibility.PRIVATE) return false;

  // Rule 4: PUBLISHED + PUBLIC/UNLISTED, and CANCELLED, are visible.
  return true;
}

/**
 * The Prisma filter that selects events eligible for public
 * discovery: PUBLISHED and PUBLIC.
 *
 * Kept next to canViewEvent() because they are two expressions of
 * the same policy: "what is visible to the world". If the definition
 * of "discoverable" ever changes, both live in this file, and a
 * reviewer sees them together.
 *
 * Not used yet - discovery endpoints arrive in Phase 17. Defined
 * here so that phase does not have to invent or duplicate the rule.
 *
 * Additional filters (date, distance, category, price) layer on top
 * in later phases. This is the *visibility* portion only.
 */
export const DISCOVERY_VISIBILITY_FILTER = {
  status: EventStatus.PUBLISHED,
  visibility: EventVisibility.PUBLIC,
} satisfies Prisma.EventWhereInput;
