import { IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Body for POST /auth/refresh and POST /auth/logout.
 *
 * Both endpoints take the same input: the refresh token the client
 * received from /auth/login or the previous /auth/refresh.
 *
 * Note the wide MinLength/MaxLength: the token is 86 characters of
 * base64url (512 bits of randomness), but the bounds are set with
 * headroom so a future format change (longer token, different
 * encoding) doesn't require touching the DTO.
 */
export class RefreshTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  refreshToken!: string;
}
