import { createHash, randomBytes, randomUUID } from 'node:crypto';

import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, RefreshTokenRevokedReason, UserRole } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto } from './dto/login.dto';
import type { RefreshTokenDto } from './dto/refresh.dto';
import type { RegisterDto } from './dto/register.dto';
import { PasswordService } from './password/password.service';

// Refresh token lifetime: 7 days. See Phase 8b.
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
    private readonly passwords: PasswordService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const email = dto.email.trim().toLowerCase();

    // The common-password check is enforced by the DTO decorator
    // (@IsNotCommonPassword), so by the time execution reaches here
    // the password has already been deemed acceptable. The service
    // only does the expensive part: hashing.
    const passwordHash = await this.passwords.hash(dto.password);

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
   * Upgrade a USER to HOST.
   *
   * Semantics:
   *   - USER  -> HOST   (the normal case)
   *   - HOST  -> no-op  (idempotent; returns current state)
   *   - ADMIN -> no-op  (an admin must never be downgraded by
   *                      calling this endpoint)
   *
   * Concurrency:
   *   The update is a single `updateMany` with `role = USER` in the
   *   WHERE clause. If an admin promotes the user to ADMIN at the
   *   same moment, the update matches zero rows and we re-read the
   *   current state. This is the same pattern as the refresh-token
   *   rotation in Phase 8b.
   *
   * Why instant, not approval-gated:
   *   Becoming a host is the event-platform equivalent of opening a
   *   seller account. Requiring an admin to approve every host would
   *   not scale and would gate a legitimate self-service action
   *   behind a manual queue. Verification for specific capabilities
   *   (large events, paid events) is a separate concern that arrives
   *   with Phase 63 and gates the capability, not the role.
   */
  async becomeHost(userId: string): Promise<PublicUser> {
    // Atomic upgrade: only fires if the user is still exactly USER.
    const result = await this.prisma.user.updateMany({
      where: { id: userId, role: UserRole.USER },
      data: { role: UserRole.HOST },
    });

    if (result.count === 1) {
      // Freshly upgraded. Log the id, not the email (§42).
      this.logger.log(`User ${userId} upgraded from USER to HOST.`);
    }
    // result.count === 0 means either:
    //   - the user is already HOST or ADMIN (benign, expected on a
    //     second call), or
    //   - the account was deleted between authentication and this
    //     call (race).
    // Either way, fall through to a re-read that returns the truth
    // (or throws if the account is gone - reuse the Phase 8a method).

    return this.findByIdOrFail(userId);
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

    // User not found: spend the same CPU as a real verify, then fail
    // with the same generic message as a wrong password.
    if (!user) {
      await this.passwords.verifyDummy(dto.password);
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordMatches = await this.passwords.verify(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      this.logger.warn(`Login failed: invalid credentials.`);
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Rehash-on-login: if the stored hash uses an older bcrypt cost
    // than the current setting, upgrade it now, while we are certain
    // the user knows the password. This is what lets BCRYPT_ROUNDS be
    // raised in a future phase without forcing every user to reset.
    //
    // Deliberately not awaited from the caller's perspective: if the
    // update fails (transient DB issue, etc.), the login still
    // succeeds and the next login will retry. Rehashing is an
    // optimisation, not a correctness requirement.
    if (this.passwords.needsRehash(user.passwordHash)) {
      this.scheduleRehash(user.id, dto.password);
    }

    const publicUser: PublicUser = {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };

    const familyId = randomUUID();
    return this.issueTokenPair(publicUser, familyId);
  }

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

    if (!stored) {
      this.logger.warn('Refresh failed: unknown token.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    if (stored.revokedAt !== null) {
      await this.revokeFamily(
        stored.familyId,
        RefreshTokenRevokedReason.REUSE_DETECTED,
      );
      this.logger.warn('Refresh failed: reuse detected; family revoked.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    if (stored.expiresAt < new Date()) {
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

    const rotate = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: RefreshTokenRevokedReason.ROTATED,
      },
    });

    if (rotate.count === 0) {
      await this.revokeFamily(
        stored.familyId,
        RefreshTokenRevokedReason.REUSE_DETECTED,
      );
      this.logger.warn('Refresh failed: rotation race; family revoked.');
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const publicUser: PublicUser = {
      id: stored.user.id,
      email: stored.user.email,
      role: stored.user.role,
      createdAt: stored.user.createdAt,
    };

    return this.issueTokenPair(publicUser, stored.familyId);
  }

  async logout(dto: RefreshTokenDto): Promise<void> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, revokedAt: true },
    });

    if (!stored || stored.revokedAt !== null) {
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
   * Fire-and-forget bcrypt rehash + DB update.
   *
   * Deliberately not awaited by the caller: the login response should
   * not be delayed by a hash+write that the user did not ask for. The
   * only observable failure mode is a stale hash on the row, which the
   * next login will retry.
   */
  private scheduleRehash(userId: string, plaintext: string): void {
    void (async () => {
      try {
        const newHash = await this.passwords.hash(plaintext);
        await this.prisma.user.update({
          where: { id: userId },
          data: { passwordHash: newHash },
        });
        this.logger.log(`Rehashed password for user ${userId}.`);
      } catch (error) {
        // Swallow. Next login will retry; not a security issue.
        this.logger.warn(
          `Failed to rehash password for user ${userId}: ${String(error)}`,
        );
      }
    })();
  }

  private async issueTokenPair(
    user: PublicUser,
    familyId: string,
  ): Promise<RefreshResult> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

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

  private async revokeFamily(
    familyId: string,
    reason: RefreshTokenRevokedReason,
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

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
