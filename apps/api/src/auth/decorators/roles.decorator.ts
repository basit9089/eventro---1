import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@prisma/client';

/**
 * Metadata key the global RolesGuard reads to learn which roles may
 * access a route. Exported so the guard and decorator agree.
 */
export const ROLES_KEY = 'roles';

/**
 * Restrict a route to users whose role is in the given list.
 *
 * Semantics:
 *   - No @Roles() on a route    -> any authenticated user.
 *   - @Roles(ADMIN)             -> ADMIN only.
 *   - @Roles(ADMIN, HOST)       -> ADMIN or HOST.
 *
 * There is deliberately no hierarchy: @Roles(ADMIN) does NOT mean
 * "ADMIN or anything above". Enforcing a hierarchy requires a
 * defined ordering and a decision about which roles dominate which.
 * That's a product concern, not a runtime one; if the product ever
 * needs it, add it here as an explicit rule.
 *
 * The role list uses the UserRole enum from Prisma, which generates
 * the exact union type. A typo like @Roles('ADMN') is a compile error.
 */
export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
