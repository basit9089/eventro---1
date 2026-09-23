import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { RequestWithUser } from '../guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../types';

/**
 * Injects the authenticated user - or one of its fields - into a
 * controller method parameter.
 *
 * Usage:
 *   me(@CurrentUser() user: AuthenticatedUser) { ... }
 *   id(@CurrentUser('id') id: string) { ... }
 *
 * Only meaningful on routes protected by JwtAuthGuard. Using it on
 * an unguarded route yields `undefined` rather than throwing: the
 * guard is the single place that decides whether a request is
 * authenticated, and duplicating that decision here would create
 * two sources of truth.
 */
export const CurrentUser = createParamDecorator(
  (field: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    return field ? user?.[field] : user;
  },
);
