import type { UserRole } from '@prisma/client';

/**
 * The decoded contents of an access token.
 *
 * Field names follow the JWT standard where one exists:
 *   - `sub` (subject) is the standard claim for "who this token is
 *     about" - here, the user id.
 *   - `iat` and `exp` are standard issued-at and expiry timestamps,
 *     added automatically by the signing library.
 *
 * `email` and `role` are custom claims. They let guarded routes
 * answer "which user?" and "what can they do?" without a database
 * round-trip. The trade-off is documented in the phase summary:
 * a role change becomes visible only when the token expires.
 */
export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

/**
 * The shape the JwtAuthGuard attaches to `request.user`.
 *
 * Kept deliberately separate from JwtPayload: if the token format
 * ever changes (extra claims, renamed fields), only the guard needs
 * to change. Controllers continue to see this stable interface via
 * @CurrentUser().
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
}
