import { createHash, randomBytes, randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  Prisma,
  RefreshTokenRevokedReason,
  type UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto } from './dto/login.dto';
import type { RefreshTokenDto } from './dto/refresh.dto';
import type { RegisterDto } from './dto/register.dto';

const BCRYPT_ROUNDS = 12;

// Fixed, public, non-credential bcrypt hash for login timing
// equalisation. See Phase 7/8a for reasoning.
const DUMMY_HASH_FOR_TIMING =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZB.eBfLxbLxfLO/1Ar/1nW0tUq5jfa';

// Refresh token lifetime: 7 days. Long enough that a user is not
// forced to re-authenticate weekly, short enough that a stolen token
// has a bounded window. Rotation (below) makes the real exposure
// window much shorter than this - the next legitimate refresh kills
// any stolen sibling.
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface LoginResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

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

  async login(dto: LoginDto): Promise<LoginResult> {
    const email = dto.email.trim().toLowerCase();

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

    if (!user) {
      await bcrypt.compare(dto.password, DUMMY_HASH_FOR_TIMING);
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };

    // A fresh login starts a fresh token family. This is a new
    // session, distinct from any other browser/tab/device the same
    // user may already be logged in on.
    const familyId = randomUUID();

    return this.issueTokenPair(publicUser, familyId);
  }

  /**
   * Exchange a valid refresh token for a new pair.
   *
   * Rotation and reuse detection:
   *   1. Find the token by hash. Not found -> 401.
   *   2. If already revoked -> REUSE. Revoke the whole family. 401.
   *   3. If expired -> 401.
   *   4. Atomically revoke it. If the update loses a race -> REUSE.
   *   5. Issue a new access token + a new refresh token in the
   *      SAME family.
   *
   * Step 4 is what makes rotation safe under concurrent requests.
   * See the explanation for the READ COMMITTED semantics.
   */
  async refresh(dto: RefreshTokenDto): Promise<RefreshResult> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, email: true, role: true, createdAt: true },
        },
      },
    });

    // Case 1: unknown token. Same generic error as every other failure.
    if (!stored) {
      this.logger.warn('Refresh failed: unknown token.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // Case 2: revoked token -> REUSE. This is the interesting case.
    // A revoked token should never be presented again: the client
    // that received it either rotated (got a new one) or logged out.
    // Presenting it now means someone replayed an old value.
    if (stored.revokedAt !== null) {
      await this.revokeFamily(
        stored.familyId,
        RefreshTokenRevokedReason.REUSE_DETECTED,
      );
      this.logger.warn('Refresh failed: reuse detected; family revoked.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // Case 3: expired.
    if (stored.expiresAt < new Date()) {
      // Mark it revoked so the row reflects reality. Not strictly
      // necessary, but keeps the table honest for future audits.
      await this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: {
          revokedAt: new Date(),
          revokedReason: RefreshTokenRevokedReason.ROTATED,
        },
      });
      this.logger.warn('Refresh failed: token expired.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // Case 4: atomic rotate. updateMany only touches rows where
    // revokedAt is still null. Two concurrent requests with the same
    // token: exactly one wins, the other sees count === 0.
    const rotate = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: RefreshTokenRevokedReason.ROTATED,
      },
    });

    if (rotate.count === 0) {
      // Lost the race. Treat as reuse - someone else (or an attacker)
      // just used this exact token. Revoke the family and fail.
      await this.revokeFamily(
        stored.familyId,
        RefreshTokenRevokedReason.REUSE_DETECTED,
      );
      this.logger.warn('Refresh failed: rotation race; family revoked.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // Case 5: issue a new pair in the same family.
    const publicUser: PublicUser = {
      id: stored.user.id,
      email: stored.user.email,
      role: stored.user.role,
      createdAt: stored.user.createdAt,
    };

    return this.issueTokenPair(publicUser, stored.familyId);
  }

  /**
   * Revoke the presented refresh token.
   *
   * Idempotent: logging out with an already-revoked or unknown token
   * succeeds silently. The client is trying to invalidate a session
   * it may no longer have the current token for; refusing would only
   * frustrate them without a security benefit.
   */
  async logout(dto: RefreshTokenDto): Promise<void> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, revokedAt: true },
    });

    if (!stored || stored.revokedAt !== null) {
      // Unknown or already dead. Nothing to do.
      return;
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: {
        revokedAt: new Date(),
        revokedReason: RefreshTokenRevokedReason.LOGOUT,
      },
    });
  }

  async findByIdOrFail(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, createdAt: true },
    });

    if (!user) {
      throw new UnauthorizedException('Account no longer exists.');
    }

    return user;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /**
   * Create an access token + refresh token pair.
   *
   * The access token is a JWT signed with JWT_SECRET.
   * The refresh token is an opaque random string, stored as a hash.
   * They look completely different, on purpose.
   */
  private async issueTokenPair(
    user: PublicUser,
    familyId: string,
  ): Promise<RefreshResult> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    // 512 bits of randomness, base64url-encoded (86 chars, no padding).
    // crypto.randomBytes is a CSPRNG - never Math.random for tokens.
    const plaintextRefreshToken = randomBytes(64).toString('base64url');

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashRefreshToken(plaintextRefreshToken),
        familyId,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return { user, accessToken, refreshToken: plaintextRefreshToken };
  }

  /**
   * Revoke every still-active token in a family.
   *
   * Used when reuse is detected: it invalidates the legitimate
   * client's current token too, forcing both the attacker and the
   * real user to re-authenticate. Only the real user can succeed at
   * that, so the attacker is locked out.
   */
  private async revokeFamily(
    familyId: string,
    reason: RefreshTokenRevokedReason,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  /**
   * SHA-256 hex digest of a refresh token.
   *
   * Why SHA-256 and NOT bcrypt, unlike passwords:
   *
   *   - A refresh token is 512 bits of uniform randomness. There is
   *     no "weak" token to protect against guessing - the entire
   *     input space is unguessable by construction.
   *   - bcrypt exists to slow down brute-force attacks on *low-entropy*
   *     inputs like human passwords. It offers no benefit on a
   *     512-bit random string, and it makes every /auth/refresh call
   *     cost ~250ms of CPU.
   *   - SHA-256 is fast, deterministic, and irreversible given the
   *     input space. It is the correct tool for hashing a high-entropy
   *     credential.
   */
  private hashRefreshToken(plaintext: string): string {
    return createHash('sha256').update(plaintext).digest('hex');
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
