import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

/**
 * Known weak secrets that must never be accepted as a JWT signing
 * key. These are the placeholder strings from .env.example and
 * common copy-paste defaults. Booting with one of them would mean
 * every token is trivially forgeable, so we fail loudly instead.
 */
const WEAK_JWT_SECRETS = new Set(['jwt secret', 'secret', 'changeme', '']);

@Module({
  imports: [
    // registerAsync, not register. The factory runs during module
    // initialisation - after main.ts has loaded the repo-root .env.
    // register() would read process.env at import time, before
    // dotenv.config() ran, and capture undefined.
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;

        if (!secret || WEAK_JWT_SECRETS.has(secret)) {
          throw new Error(
            'JWT_SECRET is missing or set to a known placeholder. ' +
              'Generate one with `openssl rand -base64 48` and set it ' +
              'in the repo-root .env file.',
          );
        }

        return {
          secret,
          signOptions: {
            // Short-lived access token. 15 minutes is long enough for
            // a browsing session and short enough that a leaked token
            // is soon worthless. Refresh tokens arrive in Phase 8b.
            expiresIn: '15m',
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard],
  // Exported so future feature modules can apply JwtAuthGuard to
  // their own controllers without re-importing JwtModule.
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
