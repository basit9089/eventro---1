import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { Prisma, type UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import type { RegisterDto } from './dto/register.dto';

/**
 * bcrypt cost factor. Each +1 doubles the work.
 *
 * 12 is a defensible modern baseline: roughly 200–300ms per hash on
 * 2024-class hardware. Invisible for a single interactive signup,
 * brutally slow for an offline attacker with a stolen hash dump.
 *
 * Phase 9 revisits this number as part of password-policy hardening.
 */
const BCRYPT_ROUNDS = 12;

/**
 * Fields safe to return to the client.
 *
 * `passwordHash` is deliberately absent. Using an explicit `select`
 * on every Prisma query that returns a user means the hash never
 * even enters the response object to begin with — much safer than
 * loading it and then remembering to strip it.
 */
export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new user account.
   *
   * The flow is deliberately simple:
   *   1. Normalise the email.
   *   2. Hash the password (always, even if the insert will fail).
   *   3. Attempt the insert.
   *   4. Translate the unique-violation error into a 409.
   *
   * Step 2 before step 3 is intentional. It keeps the total time
   * for a "success" and a "duplicate email" response roughly equal,
   * which removes a small timing side channel. It also means we
   * never write a plaintext password to any code path.
   */
  async register(dto: RegisterDto): Promise<PublicUser> {
    // Normalise. Prisma does not lowercase for us, and we do not
    // want "A@x.com" and "a@x.com" to be separate accounts.
    const email = dto.email.trim().toLowerCase();

    // Hash before touching the database. bcrypt output is a fixed
    // 60-character string that includes the salt; there is nothing
    // secret to store separately.
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        // Note the explicit `select`: the created user is returned
        // with only these four fields, so passwordHash is never in
        // memory on this code path.
        data: { email, passwordHash },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });
      return user;
    } catch (error) {
      // Prisma raises P2002 for any unique-constraint violation.
      // Only the email field is unique on User, so this is
      // unambiguous — but the helper makes it explicit and lets
      // future models reuse the same pattern.
      if (this.isUniqueViolation(error)) {
        // Do NOT log the DTO here — it contains the plaintext password.
        this.logger.warn(`Registration rejected: email already in use.`);
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      // Anything else is unexpected; re-throw so the default NestJS
      // exception filter returns a 500. The client must never see
      // internal error details.
      throw error;
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
