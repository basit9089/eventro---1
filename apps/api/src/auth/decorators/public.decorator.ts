import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key the global JwtAuthGuard reads to decide whether a route
 * requires authentication. Exported so the guard and the decorator
 * cannot drift on the exact string.
 */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Opt a route (or an entire controller) out of authentication.
 *
 * With the JwtAuthGuard registered globally, every route requires a
 * valid access token by default. Adding @Public() marks a route as
 * reachable without one.
 *
 * Every use of @Public() is a security decision and should be
 * justified in a comment or in the endpoint's documentation. The
 * decorator name is intentionally loud — a reviewer scanning a
 * controller should never miss it.
 *
 * Can be applied at the class level (all routes in the controller)
 * or the method level (just that route). A method-level @Public()
 * overrides the class-level requirement; see JwtAuthGuard for the
 * exact precedence rule.
 */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);
