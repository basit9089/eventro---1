import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key the global JwtAuthGuard reads to learn whether a
 * route permits anonymous access with an optional bearer token.
 */
export const OPTIONAL_AUTH_KEY = 'optionalAuth';

/**
 * Like @Public(), except the token is parsed if the client sends one.
 *
 * Behaviour:
 *
 *   - No Authorization header     -> route runs anonymously.
 *                                    request.user is undefined.
 *   - Valid Bearer token          -> request.user is attached.
 *   - Invalid Bearer token        -> 401 Unauthorized.
 *
 * Why reject an invalid token rather than silently downgrade to
 * anonymous:
 *
 *   If a client sends a credential, and the credential is wrong,
 *   they deserve to know. A silent downgrade would show a stripped
 *   down version of the page (no "you own this" badge, no saved
 *   state) with no indication of why. The frontend cannot act on a
 *   silent downgrade; it can act on a 401 by refreshing and retrying.
 *
 * This is the correct auth mode for routes whose *content* varies by
 * viewer but which are useful even to anonymous visitors - public
 * event pages, discovery listings, and similar.
 *
 * Precedence: @Public() wins over @OptionalAuth(). A route marked
 * with both is genuinely public and the token is ignored.
 */
export const OptionalAuth = (): MethodDecorator & ClassDecorator =>
  SetMetadata(OPTIONAL_AUTH_KEY, true);
