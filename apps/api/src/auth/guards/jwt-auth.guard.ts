import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedUser, JwtPayload } from '../types';

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

/**
 * Verifies a `Authorization: Bearer <token>` header and, if valid,
 * attaches the user to the request.
 *
 * Registered GLOBALLY in AppModule, so every route in the app runs
 * through this guard unless explicitly marked @Public(). This is a
 * default-deny model: forgetting to add protection is impossible;
 * you must actively opt out.
 *
 * Every failure mode throws the same 401 with the same message:
 * missing header, wrong scheme, malformed token, bad signature,
 * expired token. An attacker cannot distinguish them.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check @Public() first. getAllAndOverride checks the handler
    // before the class, so a method-level @Public() wins over a
    // controller-level requirement.
    //
    // This check is why the guard is safe to register globally:
    // every existing public endpoint can opt out with one decorator.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);

    if (!token) {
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
      // Swallow the specific cause (expired, bad signature, ...).
      // The client sees the same message for every failure.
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
