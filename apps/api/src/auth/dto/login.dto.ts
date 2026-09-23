import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Shape of the request body for POST /auth/login.
 *
 * Note the asymmetry with RegisterDto: the password here has
 * MinLength(1), not MinLength(8).
 *
 * Why? Register enforces the password POLICY (>=8 chars) on the way
 * in. Login does not — it only verifies that the password is correct.
 * Consider the case of a legacy account whose password is 6 chars
 * because the policy changed later: registration would reject it,
 * but login must still work. Applying the current policy on login
 * would lock out valid users and, worse, give the attacker a signal
 * ("this request didn't even reach the hash check, so the password
 * violates a policy the server enforces").
 *
 * The upper bound (72) still applies because bcrypt truncates there
 * regardless of direction — see RegisterDto's explanation.
 */
export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}
