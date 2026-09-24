import { Injectable } from '@nestjs/common';
import type { UserRole } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

/**
 * A user as seen by an administrator. Deliberately stricter than the
 * public shape: no passwordHash, and the field set is closed so a
 * future `User` column can never leak through this endpoint by
 * accident.
 */
export interface AdminUserSummary {
  id: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List the most recently registered users.
   *
   * Deliberately simple for Phase 10 — this exists to prove the
   * role-guard chain works, not to be the final admin user list.
   * Pagination, filtering, and search arrive in the phases that
   * build out the admin surface (63–67).
   *
   * The 100-row cap is a safety net, not a product decision: an
   * unbounded list would be a trivially exploitable DoS the moment
   * a real admin endpoint replaces this.
   */
  async listRecentUsers(): Promise<AdminUserSummary[]> {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
  }
}
