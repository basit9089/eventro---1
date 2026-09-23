import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { AuthService, type PublicUser } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

/**
 * Public auth endpoints. Nothing here requires a token yet — that
 * arrives in Phase 8. Phase 10 will add the flip side: guards that
 * protect *other* endpoints by requiring a token issued here and
 * by /login.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /auth/register
  // 201 is NestJS's default for POST, but stating it makes the
  // contract visible in the code.
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto);
  }

  // POST /auth/login
  // 200 OK on success. Nothing is created, so 200 is correct —
  // 201 would misrepresent "logged in" as "a resource was created".
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<PublicUser> {
    return this.authService.login(dto);
  }
}
