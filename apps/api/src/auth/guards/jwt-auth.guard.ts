import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import { OPTIONAL_AUTH_KEY } from '../decorators/optional-auth.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedUser, JwtPayload } from '../types';

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

/**
 * Verifies a `Authorization: Bearer <token>` header and, if valid,
 * attaches the user to the request.
 *
 * Registered GLOBALLY in AppModule. Three auth modes, chosen by
 * decorator on the handler or controller:
 *
 *   @Public()       -> allow, never inspect the token, no user attached.
 *   @OptionalAuth() -> allow if no token; attach user if valid token;
 *                      401 if an invalid token was supplied.
 *   (default)       -> 401 unless a valid token is supplied.
 *
 * Every failure returns the same 401 with the same message, so an
 * attacker cannot distinguish failure modes.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. @Public() short-circuits everything. A public route never
    //    inspects the token, so an invalid one on a public route
    //    cannot cause a 401 - the request is anonymous by definition.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // 2. @OptionalAuth() flips the "missing token" branch from deny
    //    to allow. All other behaviour is identical.
    const isOptional = this.reflector.getAllAndOverride<boolean>(
      OPTIONAL_AUTH_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);

    if (!token) {
      if (isOptional) return true;
      throw new UnauthorizedException('Missing or invalid token.');
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

      request.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };

      return true;
    } catch {
      // A token was supplied and it failed verification. Even on an
      // optional-auth route, this is an error - see the decorator's
      // doc comment for the full reasoning.
      throw new UnauthorizedException('Missing or invalid token.');
    }
  }

  private extractBearerToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (!header) return undefined;

    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) return undefined;

    return token;
  }
}
