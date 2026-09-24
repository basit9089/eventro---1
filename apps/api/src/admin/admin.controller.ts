import { Controller, Get } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { Roles } from '../auth/decorators/roles.decorator';
import { AdminService, type AdminUserSummary } from './admin.service';

/**
 * Admin-only endpoints.
 *
 * Everything under /admin is protected by two layers:
 *
 *   1. JwtAuthGuard (global) - the request must carry a valid token.
 *      There is no @Public() on this controller, so a tokenless
 *      request is rejected with 401 before reaching the handler.
 *
 *   2. RolesGuard (global) - the @Roles(ADMIN) decorator below means
 *      the authenticated user's role must be ADMIN. A USER or HOST
 *      is rejected with 403.
 *
 * Both guards run before any handler code. There is no path where
 * admin logic executes for a non-admin caller.
 */
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // GET /admin/users
  // Returns the most recently created users, up to a hard cap of 100.
  @Get('users')
  listUsers(): Promise<AdminUserSummary[]> {
    return this.adminService.listRecentUsers();
  }
}
