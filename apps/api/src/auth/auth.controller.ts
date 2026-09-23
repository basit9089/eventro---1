import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';

import {
  AuthService,
  type LoginResult,
  type PublicUser,
  type RefreshResult,
} from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { AuthenticatedUser } from './types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.authService.login(dto);
  }

  // POST /auth/refresh
  // Takes a refresh token, returns a fresh access + refresh pair.
  // No access token required - the refresh token is the credential.
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto): Promise<RefreshResult> {
    return this.authService.refresh(dto);
  }

  // POST /auth/logout
  // Revokes the presented refresh token. Idempotent - logging out
  // with an unknown or already-dead token still returns 204.
  //
  // Note: this does NOT invalidate the access token. Access tokens
  // are stateless JWTs; they expire on their own. In the meantime
  // they remain valid, which is the documented trade-off of short
  // lifetimes. Session-wide revocation would require a blocklist,
  // which is deferred until a concrete need appears.
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body() dto: RefreshTokenDto): Promise<void> {
    await this.authService.logout(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<PublicUser> {
    return this.authService.findByIdOrFail(user.id);
  }
}
