import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Shape of the request body for POST /auth/register.
 *
 * Rules that matter here:
 *  - There is NO `role` field. New users are always USER, decided
 *    server-side. If the client sends a `role` field, the global
 *    ValidationPipe's `forbidNonWhitelisted` rejects the request
 *    with a 400. This is the concrete defence against privilege
 *    escalation via registration.
 *  - `password` has a hard upper bound of 72. bcrypt silently
 *    truncates input past 72 bytes, which means two different
 *    passwords could hash to the same value. Rejecting long
 *    passwords is the correct fix, not silently truncating.
 */
export class RegisterDto {
  // Standard email format check. Max 254 is the RFC 5321 limit on
  // the total address length.
  @IsEmail()
  @MaxLength(254)
  email!: string;

  // Min 8 is the floor recommended by NIST SP 800-63B for a
  // single-factor password. Phase 9 reviews policy in more depth
  // (common-password checks, etc.); 8 is the honest starting point.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}
