import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PasswordService } from './password/password.service';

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
            // is soon worthless.
            expiresIn: '15m',
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, JwtAuthGuard],
  // Exported so future feature modules (profile, admin user management)
  // can reuse password hashing without re-implementing bcrypt calls.
  // JwtModule is re-exported so the globally-registered JwtAuthGuard
  // (an AppModule-level APP_GUARD) can inject JwtService — it resolves
  // dependencies in the root context, which only sees module exports.
  exports: [AuthService, PasswordService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
