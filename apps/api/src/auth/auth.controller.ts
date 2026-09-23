import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';

import { AuthService, type LoginResult, type PublicUser } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import type { AuthenticatedUser } from './types';

/**
 * Auth endpoints.
 *
 * `register` and `login` are public - they are how a client gets a
 * token in the first place. `me` demonstrates the protected side:
 * it requires a valid access token and returns the authenticated
 * user.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /auth/register
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto);
  }

  // POST /auth/login
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.authService.login(dto);
  }

  // GET /auth/me
  //
  // The first protected route. JwtAuthGuard runs before the handler
  // and either throws 401 or attaches `request.user`. @CurrentUser()
  // then reads that attached user.
  //
  // The response is a DB lookup, not the token contents. The token
  // proves who you are; the DB tells you what you are *now*.
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<PublicUser> {
    return this.authService.findByIdOrFail(user.id);
  }
}
