/**
 * A starter blocklist of passwords that are too common to accept.
 *
 * Where this list comes from:
 *   - Roughly the top 60 entries from every published "worst passwords"
 *     report of the last few years.
 *   - Plus a handful of Eventra-specific obvious choices.
 *
 * This is deliberately a SMALL list. Its job is to stop the passwords
 * that appear in real credential-stuffing attacks, not to be exhaustive.
 * For a fully-maintained blocklist, the upgrade path is one of:
 *
 *   1. Bundle a larger static list from the "SecLists" project
 *      (~10,000 entries, ships as a text file).
 *
 *   2. Query the HaveIBeenPwned Pwned Passwords API using k-anonymity
 *      (send the first 5 chars of the SHA-1 hash, get back a list of
 *      matching suffixes). No plaintext leaves the server.
 *      https://haveibeenpwned.com/API/v3#PwnedPasswords
 *
 * Both are valid next steps and neither is required today. The
 * IMPORTANT thing is that this file exists as the single place a
 * future phase would change - no other file needs editing to upgrade.
 *
 * Comparison rules (see `isCommonPassword()` in password.service.ts):
 *   - Case-insensitive: "PASSWORD" is as bad as "password".
 *   - Trailing digits are stripped before the check, so "password123"
 *     and "qwerty2024" are rejected.
 */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  '12345',
  '1234',
  '111111',
  '000000',
  '121212',
  '666666',
  '123123',
  '654321',
  'abc123',
  'qwerty',
  'qwertyuiop',
  'qwerty123',
  'asdfgh',
  'asdfghjkl',
  'zxcvbnm',
  'password',
  'password1',
  'password123',
  'password1234',
  'passw0rd',
  'p@ssw0rd',
  'letmein',
  'welcome',
  'welcome1',
  'monkey',
  'dragon',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'superman',
  'batman',
  'starwars',
  'master',
  'shadow',
  'michael',
  'jennifer',
  'jordan',
  'hunter',
  'trustno1',
  'iloveyou',
  'admin',
  'administrator',
  'root',
  'toor',
  'guest',
  'test',
  'test123',
  'demo',
  'changeme',
  'secret',
  'default',
  'login',
  'user',
  'eventra',
  'eventra123',
  'lagos',
  'nigeria',
]);
