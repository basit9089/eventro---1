import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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
 */
const BCRYPT_ROUNDS = 12;

/**
 * A fixed, public bcrypt hash used only for timing equalisation in
 * login(). It is NOT a secret and does NOT correspond to any real
 * account - it is the well-known bcrypt hash of "password" at cost
 * 12, published in every bcrypt tutorial.
 */
const DUMMY_HASH_FOR_TIMING =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZB.eBfLxbLxfLO/1Ar/1nW0tUq5jfa';

/**
 * Fields safe to return to the client. `passwordHash` is deliberately
 * absent, and every Prisma query that returns a user uses an explicit
 * `select` so the hash never even enters the response object.
 */
export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

/**
 * What POST /auth/login returns on success: the public user plus a
 * signed access token the client stores and sends on future requests.
 */
export interface LoginResult {
  user: PublicUser;
  accessToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Create a new user account.
   *
   * Note: this does NOT return an access token. A fresh registration
   * is expected to be followed by a login (or, once Phase 55 lands,
   * by email verification and then a login). Keeping token issuance
   * out of register makes it a single, easily-audited code path.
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
   * Verify credentials and issue an access token.
   *
   * The credential-verification half (steps 1–3 below) is unchanged
   * from Phase 7 and retains all of its security properties:
   * uniform error message and uniform timing for both failure modes.
   *
   * The new half is step 4: sign a token with the user's id, email,
   * and role. The token's lifetime is configured in auth.module.ts.
   */
  async login(dto: LoginDto): Promise<LoginResult> {
    // 1. Normalise the email, so "Alice@x.com" and "alice@x.com"
    //    resolve to the same account.
    const email = dto.email.trim().toLowerCase();

    // 2. Look the user up. passwordHash is included only because we
    //    need it to compare; nothing here returns it.
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        passwordHash: true,
      },
    });

    // 3a. User not found - run a dummy comparison so the response
    //     takes the same time as a wrong-password response would,
    //     then throw the same generic error.
    if (!user) {
      await bcrypt.compare(dto.password, DUMMY_HASH_FOR_TIMING);
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    // 3b. User found - compare the supplied password to the stored
    //     hash. Same error, same message, as the branch above.
    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    // 4. Sign an access token. `sub` is the JWT-standard claim for
    //    the subject (user id). `email` and `role` are custom claims
    //    the guard uses to avoid a DB lookup per request.
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    // 5. Build the response. PublicUser is constructed explicitly
    //    (not destructured) so there is no way for a future edit to
    //    accidentally leak passwordHash.
    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };

    return { user: publicUser, accessToken };
  }

  /**
   * Load a user by id and return the safe shape, or throw 401.
   *
   * Used by GET /auth/me. A valid token proves *identity*; this
   * method provides the *current state* of that user. If their role
   * was changed by an admin since the token was signed, this returns
   * the new value, so the client is never showing stale permissions.
   */
  async findByIdOrFail(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, createdAt: true },
    });

    if (!user) {
      // The token was valid, but the account no longer exists.
      // 401 tells the client to log out and start over.
      throw new UnauthorizedException('Account no longer exists.');
    }

    return user;
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
