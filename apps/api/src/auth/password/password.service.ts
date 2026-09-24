import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { COMMON_PASSWORDS } from './common-passwords';

/**
 * bcrypt cost factor. Each +1 doubles the work.
 *
 * Why 12, and why not higher:
 *   - 12 is roughly 200–300ms per hash on 2024-class hardware. That
 *     is invisible for interactive login but makes offline brute-force
 *     of a stolen hash dump expensive.
 *   - Cost 13 or 14 would be safer in theory but starts to risk
 *     spiking server CPU under concurrent login load. At cost 14,
 *     a modest burst of 20 simultaneous logins pegs multiple cores
 *     for a full second.
 *   - The right way to change this is to raise it here, deploy, and
 *     let rehash-on-login upgrade users silently over time. No
 *     password reset required.
 *
 * If this number is ever changed, existing users keep logging in with
 * their old hashes (bcrypt verifies against whatever cost is stored
 * inside the hash). The `needsRehash()` check below upgrades them on
 * their next successful login.
 */
export const BCRYPT_ROUNDS = 12;

/**
 * A fixed, public, non-credential bcrypt hash used only for login
 * timing equalisation. See Phase 7 for the full reasoning.
 */
const DUMMY_HASH_FOR_TIMING =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZB.eBfLxbLxfLO/1Ar/1nW0tUq5jfa';

/**
 * Matches the cost factor inside any standard bcrypt hash.
 * Format: $2b$12$<53 chars of salt+digest>. The "2b" is the current
 * bcrypt variant; "2a" and "2y" are older variants with the same
 * format, still accepted by the library.
 */
const BCRYPT_COST_PATTERN = /^\$2[aby]\$(\d{2})\$/;

/**
 * All password-related logic lives here.
 *
 * Why extract it from AuthService:
 *   1. Hashing is infrastructure, not auth business logic. Keeping it
 *      here means AuthService stays focused on the login flow.
 *   2. Future phases (password change, password reset, admin creating
 *      users) will need the same hashing and policy checks. One import
 *      instead of duplicated bcrypt calls.
 *   3. The bcrypt cost, the timing-dummy, and the rehash rule are all
 *      in one file, so reviewing "how does Eventra hash passwords?"
 *      means reading 100 lines, not searching the codebase.
 */
@Injectable()
export class PasswordService {
  /**
   * Hash a plaintext password with the current cost setting.
   * The returned string embeds the cost, salt, and digest.
   */
  hash(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
  }

  /**
   * Check a plaintext password against a stored hash.
   * Returns false on any error (malformed hash, etc.) - callers
   * should treat all failures as "does not match".
   */
  async verify(plaintext: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(plaintext, hash);
    } catch {
      return false;
    }
  }

  /**
   * Spend the same CPU as a real verify() would, without checking
   * anything. Used by login() when the email does not exist, so the
   * response time does not leak whether the email is registered.
   * The result is always false and is deliberately ignored.
   */
  async verifyDummy(plaintext: string): Promise<void> {
    await bcrypt.compare(plaintext, DUMMY_HASH_FOR_TIMING);
  }

  /**
   * Does this stored hash use an older cost than the current setting?
   *
   * bcrypt embeds its cost in the hash string, so we can answer this
   * without any secrets and without re-deriving anything. Returns
   * false if the hash is malformed (defensive - a corrupt row should
   * not cause repeated rehashing attempts).
   */
  needsRehash(storedHash: string): boolean {
    const match = BCRYPT_COST_PATTERN.exec(storedHash);
    if (!match) return false;

    const storedCost = Number(match[1]);
    return Number.isFinite(storedCost) && storedCost < BCRYPT_ROUNDS;
  }

  /**
   * Is this password on the common blocklist?
   *
   * Two normalisation steps before the lookup:
   *   - Lowercase, so "PASSWORD" is caught.
   *   - Strip trailing digits, so "password123" and "qwerty2024"
   *     reduce to "password" and "qwerty" and are caught too.
   *
   * We do NOT strip whitespace: a user who inserts spaces is making
   * their password deliberately harder to guess, and we should not
   * penalise that.
   */
  isCommonPassword(plaintext: string): boolean {
    const lowered = plaintext.toLowerCase();

    if (COMMON_PASSWORDS.has(lowered)) return true;

    // Strip trailing ASCII digits and re-check.
    const withoutTrailingDigits = lowered.replace(/\d+$/, '');
    if (
      withoutTrailingDigits !== lowered &&
      COMMON_PASSWORDS.has(withoutTrailingDigits)
    ) {
      return true;
    }

    return false;
  }
}
