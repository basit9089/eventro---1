import { UserRole } from '@prisma/client';

import { Roles } from './roles.decorator';

/**
 * Shorthand for `@Roles(UserRole.HOST, UserRole.ADMIN)`.
 *
 * Why a shorthand and not the raw @Roles() everywhere:
 *
 *   1. Intent. `@HostOnly()` reads as "this route is for hosts".
 *      `@Roles(HOST, ADMIN)` reads as "this route is for these two
 *      enum values". The first is about *who*, the second is about
 *      *what* - and the first is what a reviewer is looking for.
 *
 *   2. One place to change. If Eventra ever adds a "HOST_PLUS" role,
 *      or decides that ADMIN should no longer implicitly pass host
 *      checks, the change is here, not on every host route. (No
 *      such change is planned - this is just a clean seam.)
 *
 *   3. A grep target. `rg '@HostOnly'` lists every host-scoped route
 *      in the codebase. That is useful when auditing access control.
 *
 * Does NOT check event ownership. `@HostOnly()` answers "is this
 * user a host?" It does not answer "does this user own *this*
 * event?" - that is a per-resource check performed in the service
 * layer, introduced in Phase 13.
 */
export const HostOnly = (): MethodDecorator & ClassDecorator =>
  Roles(UserRole.HOST, UserRole.ADMIN);
