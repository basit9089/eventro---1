import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import type { AuthenticatedUser, JwtPayload } from '../types';

/**
 * Express's Request, extended with the `user` property our guard
 * sets. Using a local interface (rather than globally augmenting the
 * Express namespace) keeps the addition visible only where it is
 * explicitly imported - a future reader can see exactly which files
 * expect `request.user` to exist.
 */
export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

/**
 * Verifies a `Authorization: Bearer <token>` header and, if valid,
 * attaches the user to the request.
 *
 * Every failure mode throws the same 401 with the same message:
 *   - missing header
 *   - wrong scheme (Basic, etc.)
 *   - malformed token
 *   - bad signature
 *   - expired
 *
 * An attacker should not be able to distinguish "no token" from
 * "expired token" from "forged token". Each is the same to them:
 * "you are not authenticated".
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);

    if (!token) {
      // Same generic message as every other failure below.
      throw new UnauthorizedException('Missing or invalid token.');
    }

    try {
      // verifyAsync checks: signature, algorithm, `exp`, `nbf`.
      // It throws on any failure and we translate to a 401 below.
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

      // Map the token payload to our stable request shape. `sub` is
      // the JWT-standard name for the user id.
      request.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };

      return true;
    } catch {
      // Swallow the specific cause (expired, bad signature, ...)
      // and return the same 401 as every other failure mode.
      throw new UnauthorizedException('Missing or invalid token.');
    }
  }

  /**
   * Extract the token from `Authorization: Bearer <token>`.
   * Returns undefined if the header is missing, uses a different
   * scheme, or has no token. RFC 7235 says the scheme name is
   * case-insensitive, so we lowercase before comparing.
   */
  private extractBearerToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header) return undefined;

    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) return undefined;

    return token;
  }
}
