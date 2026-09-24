import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';

import {
  AuthService,
  type LoginResult,
  type PublicUser,
  type RefreshResult,
} from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';
import type { AuthenticatedUser } from './types';

/**
 * Auth endpoints.
 *
 * Note: JwtAuthGuard is no longer declared with @UseGuards() here.
 * It is global (see AppModule). The @Public() decorator on the
 * routes that must be reachable without a token is what opts them
 * out. /auth/me is intentionally NOT marked @Public() and therefore
 * requires a token, exactly as before.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.authService.login(dto);
  }

  // @Public(): the refresh token IS the credential. Requiring an
  // access token too would defeat the endpoint's purpose — the
  // client refreshes precisely when the access token has expired.
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto): Promise<RefreshResult> {
    return this.authService.refresh(dto);
  }

  // @Public(): a user must be able to log out even if their access
  // token has already expired. The refresh token proves possession.
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body() dto: RefreshTokenDto): Promise<void> {
    await this.authService.logout(dto);
  }

  // NOT @Public() — requires a valid access token.
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<PublicUser> {
    return this.authService.findByIdOrFail(user.id);
  }
}
