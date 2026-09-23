import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, type UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto } from './dto/login.dto';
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
 * A fixed, public bcrypt hash used only for timing equalisation in
 * login(). It is NOT a secret and does NOT correspond to any real
 * account — it is the well-known bcrypt hash of the string
 * "password" at cost 12, published in every bcrypt tutorial.
 *
 * Purpose: when a login attempt arrives for an email that does not
 * exist, we still want to spend the same ~250ms of CPU as we would
 * for a real user, so response time does not leak whether the email
 * is registered. We do that by running bcrypt.compare against this
 * constant and ignoring the result.
 */
const DUMMY_HASH_FOR_TIMING =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZB.eBfLxbLxfLO/1Ar/1nW0tUq5jfa';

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
   * See Phase 6 for the full reasoning. Briefly: hash first, insert
   * second, translate a P2002 unique violation into a 409.
   */
  async register(dto: RegisterDto): Promise<PublicUser> {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    try {
      return await this.prisma.user.create({
        data: { email, passwordHash },
        select: { id: true, email: true, role: true, createdAt: true },
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        this.logger.warn(`Registration rejected: email already in use.`);
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  /**
   * Verify credentials and return the safe user shape.
   *
   * Security properties this method is responsible for:
   *
   *   1. A single 401 error for every failure mode. "No such email"
   *      and "wrong password" must be indistinguishable to the
   *      client, or the endpoint becomes an email-existence oracle.
   *
   *   2. Roughly equal response time on both paths. If we returned
   *      immediately when the email was not found, an attacker could
   *      enumerate registered emails purely by measuring latency,
   *      even without reading the error body.
   *
   *   3. The password hash is never sent to the client, even on a
   *      successful login — same `select` discipline as register.
   */
  async login(dto: LoginDto): Promise<PublicUser> {
    // Same normalisation as register, so a user who signed up as
    // "Alice@x.com" can log in as "alice@x.com".
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      // The hash is needed here to compare, but nothing else is
      // exported — PublicUser is constructed from these fields plus
      // nothing else.
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        passwordHash: true,
      },
    });

    if (!user) {
      // Equalise timing. This comparison ALWAYS returns false (the
      // dummy hash does not match any realistic input), so we throw
      // without inspecting the result. The point is the ~250ms of
      // CPU we just spent, not the boolean.
      await bcrypt.compare(dto.password, DUMMY_HASH_FOR_TIMING);

      // Same message, same exception type, as the "wrong password"
      // branch below. Do not differentiate.
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      // Same message as the "user not found" branch above.
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Strip the hash before returning. The explicit destructure is
    // another layer of safety on top of the select above — if the
    // select is ever loosened by mistake, this still removes the
    // hash from what the caller sees.
    //
    // The underscore prefix marks the variable as intentionally
    // unused; the rule's default doesn't honour that convention for
    // local variables, so it is disabled on this line only.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash: _passwordHash, ...publicUser } = user;
    return publicUser;
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
