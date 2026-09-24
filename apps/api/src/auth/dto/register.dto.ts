import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

import { IsNotCommonPassword } from '../password/is-not-common-password.validator';

/**
 * Shape of the request body for POST /auth/register.
 *
 * Rules that matter here:
 *  - There is NO `role` field. New users are always USER, decided
 *    server-side. If the client sends a `role` field, the global
 *    ValidationPipe's `forbidNonWhitelisted` rejects the request
 *    with a 400.
 *  - `password` has a hard upper bound of 72. bcrypt silently
 *    truncates input past 72 bytes. Rejecting long passwords is the
 *    correct fix, not silently truncating.
 *  - `password` must not be a common password. This is checked here,
 *    before any bcrypt work runs, so a bad password is cheap to reject.
 */
export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @IsNotCommonPassword()
  password!: string;
}
