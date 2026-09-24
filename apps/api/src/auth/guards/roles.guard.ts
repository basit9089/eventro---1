import {
  ForbiddenException,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';

import { ROLES_KEY } from '../decorators/roles.decorator';
import type { RequestWithUser } from './jwt-auth.guard';

/**
 * Enforces @Roles() metadata against the authenticated user's role.
 *
 * Runs AFTER JwtAuthGuard, which is responsible for populating
 * `request.user`. If `request.user` is absent, this guard could not
 * have run first — meaning the route is either @Public() or
 * misconfigured. Both are treated as "deny" when @Roles() is present,
 * which is the safe failure mode.
 *
 * Behaviour:
 *   - No @Roles() on the handler or class -> allow (auth is JwtAuthGuard's job).
 *   - @Roles(...) present, no user        -> deny 403.
 *   - @Roles(...) present, user role not in list -> deny 403.
 *   - @Roles(...) present, user role in list     -> allow.
 *
 * 403 Forbidden, not 401 Unauthorized:
 *   401 means "authenticate first". 403 means "you are authenticated
 *   and still not allowed". Mixing them up makes the client unable to
 *   decide whether to redirect to login or show an error page.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Read @Roles() metadata from the handler first, then the class.
    // getAllAndOverride means: if the handler has @Roles(), use that;
    // otherwise fall back to the controller's @Roles().
    const requiredRoles = this.reflector.getAllAndOverride<
      UserRole[] | undefined
    >(ROLES_KEY, [context.getHandler(), context.getClass()]);

    // No @Roles() means "any authenticated user is fine".
    // Authentication is still enforced by JwtAuthGuard.
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    // Defensive: a route with @Roles() should never have bypassed
    // JwtAuthGuard, but if it did (e.g. someone added @Public() on
    // top of @Roles()), we deny rather than crash or allow.
    if (!user) {
      this.logger.warn(
        `RolesGuard denied request: no authenticated user for a role-guarded route.`,
      );
      throw new ForbiddenException(
        'You do not have permission to access this resource.',
      );
    }

    if (!requiredRoles.includes(user.role)) {
      // Log the user id (not email — no PII in logs) and the roles
      // required. Do not log the roles the user actually has — that
      // is not sensitive, but it invites future drift toward logging
      // more and more of the token payload.
      this.logger.warn(
        `RolesGuard denied user ${user.id}: required one of [${requiredRoles.join(', ')}].`,
      );
      throw new ForbiddenException(
        'You do not have permission to access this resource.',
      );
    }

    return true;
  }
}
